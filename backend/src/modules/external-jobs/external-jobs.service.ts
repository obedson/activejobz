import crypto from 'node:crypto';
import { execute, query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateJson, isLlmConfigured } from '../../utils/llm.js';
import { buildPageMeta, parsePagination, type PageMeta } from '../../utils/pagination.js';
import { escapeLike } from '../../utils/sql.js';
import { getUserSubscription, type PlanSlug } from '../billing/billing.service.js';
import { getInterests } from '../interests/interests.service.js';
import { getFullProfile } from '../profile/profile.service.js';
import { resolveAtsFromUrl, type FreeAtsProvider } from './ats-resolver.js';
import type { ExternalJobQuery, MarketSearchInput, TrackerCreateInput } from './external-jobs.schemas.js';
import { callTregEndpoint, normalizeTregJobs, type NormalizedExternalJob, type TierLevel } from './treg.client.js';

type Row = Record<string, unknown>;

const TIER_RANK: Record<TierLevel, number> = { free: 0, pro: 1, premium: 2 };

export interface MarketSourceSpec {
  sourceKey: string;
  provider: string;
  tierRequired: TierLevel;
  costMicro: number;
  buildRequest: (input: MarketSearchInput) => {
    method: 'GET' | 'POST';
    body?: Record<string, unknown>;
    maxCostUsd?: string;
  };
}

function inferWwrCategory(keyword: string): string {
  const k = keyword.toLowerCase();
  if (k.includes('design') || k.includes('ui') || k.includes('ux')) return 'design';
  if (k.includes('devops') || k.includes('sre') || k.includes('infra') || k.includes('cloud')) return 'devops';
  if (k.includes('support') || k.includes('customer')) return 'support';
  if (k.includes('sales') || k.includes('account executive') || k.includes('marketing')) return 'sales';
  if (k.includes('product')) return 'product';
  if (k.includes('manager') || k.includes('management') || k.includes('lead')) return 'management';
  return 'programming';
}

export function filterMarketMatches(
  jobs: NormalizedExternalJob[],
  input: MarketSearchInput,
): NormalizedExternalJob[] {
  const tokens = input.keyword
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t.length >= 2);
  const locLower = input.location?.trim().toLowerCase() || '';

  const scored: Array<{ job: NormalizedExternalJob; hits: number }> = [];
  for (const job of jobs) {
    if (input.remoteOnly && job.workMode !== 'remote' && !String(job.location ?? '').toLowerCase().includes('remote') && !String(job.location ?? '').toLowerCase().includes('worldwide') && !String(job.location ?? '').toLowerCase().includes('anywhere')) {
      continue;
    }
    if (locLower) {
      const jobLoc = `${job.location ?? ''} ${job.workMode}`.toLowerCase();
      if (!jobLoc.includes(locLower) && !jobLoc.includes('worldwide') && !jobLoc.includes('anywhere')) {
        continue;
      }
    }
    if (tokens.length === 0) {
      scored.push({ job, hits: 1 });
      continue;
    }
    const haystack = `${job.title} ${job.companyName} ${job.tags.join(' ')} ${job.rawSummary ?? ''}`.toLowerCase();
    const hits = tokens.filter((t) => haystack.includes(t)).length;
    if (hits > 0) {
      scored.push({ job, hits });
    }
  }

  scored.sort((a, b) => b.hits - a.hits);
  return scored.map((entry) => entry.job);
}

const MARKET_SOURCES: MarketSourceSpec[] = [
  {
    sourceKey: 'crawl4ai.remoteok.search.jobs',
    provider: 'crawl4ai_remoteok',
    tierRequired: 'pro',
    costMicro: 150,
    buildRequest: () => ({
      method: 'POST',
      // Fetch the unfiltered RemoteOK feed once and cache across all seekers' queries.
      body: { limit: 50 },
    }),
  },
  {
    sourceKey: 'crawl4ai.indeed.search.jobs',
    provider: 'crawl4ai_indeed',
    tierRequired: 'pro',
    costMicro: 150,
    buildRequest: (input) => ({
      method: 'POST',
      body: {
        query: input.keyword,
        location: input.remoteOnly ? 'Remote' : input.location || '',
        limit: 15,
      },
    }),
  },
  {
    sourceKey: 'crawl4ai.weworkremotely.search.jobs',
    provider: 'crawl4ai_weworkremotely',
    tierRequired: 'pro',
    costMicro: 150,
    buildRequest: (input) => ({
      method: 'POST',
      // Fetch the category feed once and filter locally by multi-word keyword tokens.
      body: { category: inferWwrCategory(input.keyword), limit: 50 },
    }),
  },
  {
    sourceKey: 'crawl4ai.hackernews.jobs.hiring',
    provider: 'crawl4ai_hn',
    tierRequired: 'pro',
    costMicro: 150,
    buildRequest: (input) => ({
      method: 'POST',
      body: {
        keyword: input.keyword.split(/\s+/)[0] || input.keyword,
        remote: input.remoteOnly ?? true,
        summarize: false,
      },
    }),
  },
  {
    sourceKey: 'anyapi.linkedin.search.jobs',
    provider: 'anyapi_linkedin',
    tierRequired: 'premium',
    costMicro: 500,
    buildRequest: (input) => ({
      method: 'POST',
      body: {
        query: input.keyword,
        location: input.location || (input.remoteOnly ? 'Remote' : 'Worldwide'),
        limit: 10,
      },
    }),
  },
  {
    sourceKey: 'treg.companies.jobs.search',
    provider: 'treg_broad_search',
    tierRequired: 'premium',
    costMicro: 1000,
    buildRequest: (input) => ({
      method: 'POST',
      body: {
        title: input.keyword,
        location: input.location || undefined,
        remote: input.remoteOnly || undefined,
        limit: 10,
      },
      maxCostUsd: env.treg.routeMaxCostUsd,
    }),
  },
];

function atsToolForProvider(atsProvider: string, boardToken: string): {
  toolId: string;
  query: Record<string, string | number | boolean>;
  providerName: string;
} {
  switch (atsProvider as FreeAtsProvider) {
    case 'greenhouse':
      return { toolId: 'greenhouse.companies.jobs', query: { board_token: boardToken }, providerName: 'greenhouse' };
    case 'ashby':
      return { toolId: 'ashby.companies.jobs', query: { board: boardToken }, providerName: 'ashby' };
    case 'smartrecruiters':
      return { toolId: 'smartrecruiters.company.postings', query: { companyIdentifier: boardToken, limit: 25 }, providerName: 'smartrecruiters' };
    case 'lever':
      return { toolId: 'lever.postings.list', query: { site: boardToken, mode: 'json', limit: 25 }, providerName: 'lever' };
    case 'lever_eu':
      return { toolId: 'lever.eu.postings.list', query: { site: boardToken, mode: 'json', limit: 25 }, providerName: 'lever_eu' };
    case 'workable':
      return { toolId: 'workable.account.jobs', query: { subdomain: boardToken, details: true }, providerName: 'workable' };
  }
}

export function buildSearchCacheKey(sourceKey: string, payload: unknown): string {
  return crypto.createHash('sha256').update(`${sourceKey}:${JSON.stringify(payload)}`).digest('hex');
}

async function getCachedPayload(cacheKey: string): Promise<unknown | null> {
  const rows = await query<Row>(
    'SELECT response_json FROM search_cache WHERE cache_key = ? AND expires_at > UTC_TIMESTAMP() LIMIT 1',
    [cacheKey],
  );
  if (!rows[0]) return null;
  try {
    return JSON.parse(String(rows[0].response_json));
  } catch {
    return null;
  }
}

async function saveCachedPayload(cacheKey: string, provider: string, paramsObj: unknown, raw: unknown, costMicro: number): Promise<void> {
  await execute(
    `INSERT INTO search_cache (cache_key, provider, query_params_json, response_json, cost_micro, expires_at)
     VALUES (?, ?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? HOUR))
     ON DUPLICATE KEY UPDATE
       response_json = VALUES(response_json),
       cost_micro = VALUES(cost_micro),
       expires_at = VALUES(expires_at)`,
    [cacheKey, provider, JSON.stringify(paramsObj), JSON.stringify(raw), costMicro, env.treg.cacheTtlHours],
  );
}

async function checkGlobalAndSourceCaps(sourceKey: string, userId?: number): Promise<{ allowed: boolean; reason?: string }> {
  if (env.treg.killSwitch) {
    return { allowed: false, reason: 'External job search is paused via kill switch' };
  }

  const [sourceRows, globalRows] = await Promise.all([
    query<Row>('SELECT is_enabled, daily_call_cap, calls_today, calls_today_date FROM job_source_registry WHERE source_key = ? LIMIT 1', [sourceKey]),
    query<Row>('SELECT COALESCE(SUM(estimated_cost_micro), 0) AS global_cost FROM user_daily_usage WHERE usage_date = UTC_DATE()'),
  ]);

  const src = sourceRows[0];
  if (src) {
    if (Number(src.is_enabled) !== 1) {
      return { allowed: false, reason: `Source ${sourceKey} is disabled` };
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const sameDay = src.calls_today_date && String(src.calls_today_date).slice(0, 10) === todayStr;
    if (sameDay && Number(src.calls_today) >= Number(src.daily_call_cap)) {
      return { allowed: false, reason: `Daily provider cap reached for ${sourceKey}` };
    }
  }

  const globalCost = Number(globalRows[0]?.global_cost ?? 0);
  if (globalCost >= env.treg.globalDailyCapMicro) {
    return { allowed: false, reason: 'Global daily search budget cap reached' };
  }

  if (userId) {
    const userRows = await query<Row>(
      'SELECT estimated_cost_micro FROM user_daily_usage WHERE user_id = ? AND usage_date = UTC_DATE() LIMIT 1',
      [userId],
    );
    if (Number(userRows[0]?.estimated_cost_micro ?? 0) >= env.treg.userDailyCapMicro) {
      return { allowed: false, reason: 'Your daily search budget cap has been reached' };
    }
  }

  return { allowed: true };
}

async function recordSourceCall(sourceKey: string): Promise<void> {
  await execute(
    `UPDATE job_source_registry
     SET calls_today = CASE
       WHEN calls_today_date = UTC_DATE() THEN calls_today + 1
       ELSE 1
     END,
     calls_today_date = UTC_DATE()
     WHERE source_key = ?`,
    [sourceKey],
  );
}

async function recordUserUsage(userId: number, delta: { marketSearches?: number; trackerRefreshes?: number; aiRankings?: number; costMicro?: number }): Promise<void> {
  await execute(
    `INSERT INTO user_daily_usage (user_id, usage_date, market_searches, tracker_refreshes, ai_rankings, estimated_cost_micro)
     VALUES (?, UTC_DATE(), ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       market_searches = market_searches + VALUES(market_searches),
       tracker_refreshes = tracker_refreshes + VALUES(tracker_refreshes),
       ai_rankings = ai_rankings + VALUES(ai_rankings),
       estimated_cost_micro = estimated_cost_micro + VALUES(estimated_cost_micro)`,
    [
      userId,
      delta.marketSearches ?? 0,
      delta.trackerRefreshes ?? 0,
      delta.aiRankings ?? 0,
      delta.costMicro ?? 0,
    ],
  );
}

export async function upsertExternalJobs(jobs: NormalizedExternalJob[]): Promise<number> {
  let count = 0;
  for (const job of jobs) {
    await execute(
      `INSERT INTO external_jobs
         (provider, external_id, company_name, company_domain, title, location, work_mode,
          employment_type, salary_text, source_url, tier_required, tags_json, raw_summary, posted_at, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE
         company_name = VALUES(company_name),
         title = VALUES(title),
         location = VALUES(location),
         work_mode = VALUES(work_mode),
         employment_type = VALUES(employment_type),
         salary_text = VALUES(salary_text),
         source_url = VALUES(source_url),
         tags_json = VALUES(tags_json),
         raw_summary = VALUES(raw_summary),
         posted_at = COALESCE(VALUES(posted_at), posted_at),
         fetched_at = UTC_TIMESTAMP()`,
      [
        job.provider,
        job.externalId,
        job.companyName,
        job.companyDomain,
        job.title,
        job.location,
        job.workMode,
        job.employmentType,
        job.salaryText,
        job.sourceUrl,
        job.tierRequired,
        JSON.stringify(job.tags),
        job.rawSummary,
        job.postedAt,
      ],
    );
    count += 1;
  }
  return count;
}

export async function listTrackers(userId: number): Promise<Row[]> {
  return query<Row>(
    'SELECT * FROM company_trackers WHERE user_id = ? ORDER BY created_at DESC',
    [userId],
  );
}

export async function addTracker(userId: number, input: TrackerCreateInput): Promise<Row> {
  const resolution = resolveAtsFromUrl(input.careersUrl);
  if (!resolution.supported || !resolution.atsProvider || !resolution.boardToken) {
    throw new ApiError(422, resolution.reason, {
      upsellRequired: resolution.upsellRequired,
      domain: resolution.domain,
      atsProvider: resolution.atsProvider,
    });
  }

  const subscription = await getUserSubscription(userId);
  const existing = await query<Row>('SELECT id FROM company_trackers WHERE user_id = ?', [userId]);
  const maxAllowed = subscription.limits.maxFollowedCompanies;
  if (maxAllowed !== null && existing.length >= maxAllowed) {
    throw new ApiError(403, `Free plan supports up to ${maxAllowed} company trackers. Upgrade to Pro for unlimited companies.`, {
      upsellRequired: true,
    });
  }

  try {
    const result = await execute(
      `INSERT INTO company_trackers (user_id, company_name, careers_url, ats_provider, board_token, domain, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [
        userId,
        input.companyName,
        input.careersUrl,
        resolution.atsProvider,
        resolution.boardToken,
        resolution.domain,
      ],
    );
    const rows = await query<Row>('SELECT * FROM company_trackers WHERE id = ?', [Number(result.insertId)]);
    return rows[0];
  } catch (err) {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw ApiError.conflict('You are already tracking this company board');
    }
    throw err;
  }
}

export async function deleteTracker(userId: number, id: number): Promise<void> {
  const result = await execute('DELETE FROM company_trackers WHERE id = ? AND user_id = ?', [id, userId]);
  if (result.affectedRows === 0) {
    throw ApiError.notFound('Company tracker not found');
  }
}

async function syncSingleBoard(atsProvider: string, boardToken: string, companyName: string): Promise<{ jobsUpserted: number; fromCache: boolean; costMicro: number }> {
  const spec = atsToolForProvider(atsProvider, boardToken);
  const cacheKey = buildSearchCacheKey(spec.toolId, spec.query);
  const cached = await getCachedPayload(cacheKey);
  if (cached) {
    const normalized = normalizeTregJobs(spec.providerName, 'free', cached, companyName);
    const upserted = await upsertExternalJobs(normalized);
    return { jobsUpserted: upserted, fromCache: true, costMicro: 0 };
  }

  const capCheck = await checkGlobalAndSourceCaps(spec.toolId);
  if (!capCheck.allowed) {
    throw new ApiError(429, capCheck.reason || 'Source cap reached');
  }

  const result = await callTregEndpoint({
    toolId: spec.toolId,
    method: 'GET',
    query: spec.query,
  });
  await recordSourceCall(spec.toolId);
  await saveCachedPayload(cacheKey, spec.providerName, spec.query, result.raw, result.costMicro);
  const normalized = normalizeTregJobs(spec.providerName, 'free', result.raw, companyName);
  const upserted = await upsertExternalJobs(normalized);
  return { jobsUpserted: upserted, fromCache: false, costMicro: result.costMicro };
}

export async function runMarketSearch(userId: number, input: MarketSearchInput): Promise<{
  jobs: NormalizedExternalJob[];
  sourcesQueried: string[];
  cacheHits: number;
  estimatedCostMicro: number;
  warnings: string[];
}> {
  const subscription = await getUserSubscription(userId);
  const planSlug = subscription.planSlug as PlanSlug;

  // Enforce Free teaser limit (5 market searches / 7 days)
  if (planSlug === 'free') {
    const limit = subscription.limits.weeklyMarketSearches ?? 5;
    if (subscription.usage.weeklyMarketSearchesUsed >= limit) {
      throw new ApiError(
        403,
        `You have used all ${limit} weekly market searches on the Free plan. Upgrade to Pro for daily market-wide searches.`,
        { upsellRequired: true },
      );
    }
  }

  const maxTier: TierLevel = planSlug === 'premium' ? 'premium' : 'pro';
  // Free teaser uses cheap flat-rate pro boards (RemoteOK + WeWorkRemotely) up to 2 sources.
  let eligibleSources = MARKET_SOURCES.filter((src) => {
    if (planSlug === 'free') {
      return src.sourceKey === 'crawl4ai.remoteok.search.jobs' || src.sourceKey === 'crawl4ai.weworkremotely.search.jobs';
    }
    return TIER_RANK[src.tierRequired] <= TIER_RANK[maxTier];
  });

  if (input.sources && input.sources.length > 0) {
    const requested = new Set(input.sources);
    const filtered = eligibleSources.filter((src) => requested.has(src.sourceKey) || requested.has(src.provider));
    if (filtered.length > 0) {
      eligibleSources = filtered;
    }
  }

  // Keep per-search cost bounded: query up to 2 boards on Free teaser, 3 on Pro/Premium
  const selected = eligibleSources.slice(0, planSlug === 'free' ? 2 : 3);
  const collected: NormalizedExternalJob[] = [];
  const sourcesQueried: string[] = [];
  const warnings: string[] = [];
  let cacheHits = 0;
  let totalCostMicro = 0;

  for (const src of selected) {
    const reqSpec = src.buildRequest(input);
    const cacheKey = buildSearchCacheKey(src.sourceKey, reqSpec.body ?? {});
    const cached = await getCachedPayload(cacheKey);
    const resultTier: TierLevel = planSlug === 'free' ? 'free' : src.tierRequired;

    if (cached) {
      const normalized = normalizeTregJobs(src.provider, resultTier, cached);
      if (normalized.length > 0) {
        cacheHits += 1;
        sourcesQueried.push(src.provider);
        const matched = filterMarketMatches(normalized, input);
        await upsertExternalJobs(matched);
        collected.push(...matched);
        continue;
      }
    }

    const cap = await checkGlobalAndSourceCaps(src.sourceKey, userId);
    if (!cap.allowed) {
      warnings.push(cap.reason || `Skipped ${src.provider}`);
      continue;
    }

    try {
      const response = await callTregEndpoint({
        toolId: src.sourceKey,
        method: reqSpec.method,
        body: reqSpec.body,
        maxCostUsd: reqSpec.maxCostUsd,
      });
      await recordSourceCall(src.sourceKey);
      const billed = response.costMicro > 0 ? response.costMicro : src.costMicro;
      totalCostMicro += billed;
      const normalized = normalizeTregJobs(src.provider, resultTier, response.raw);
      if (normalized.length > 0) {
        await saveCachedPayload(cacheKey, src.provider, reqSpec.body ?? {}, response.raw, billed);
      }
      const matched = filterMarketMatches(normalized, input);
      await upsertExternalJobs(matched);
      collected.push(...matched);
      sourcesQueried.push(src.provider);
    } catch (err) {
      warnings.push(`${src.provider}: ${err instanceof Error ? err.message : 'unavailable'}`);
    }
  }

  if (sourcesQueried.length > 0) {
    await recordUserUsage(userId, { marketSearches: 1, costMicro: totalCostMicro });
  }

  return {
    jobs: collected,
    sourcesQueried,
    cacheHits,
    estimatedCostMicro: totalCostMicro,
    warnings,
  };
}

export async function refreshForUser(userId: number): Promise<{
  trackersSynced: number;
  jobsUpserted: number;
  estimatedCostMicro: number;
  warnings: string[];
}> {
  const subscription = await getUserSubscription(userId);
  if (subscription.usage.todayTrackerRefreshes >= subscription.limits.dailyRefreshLimit) {
    throw new ApiError(
      429,
      `Daily refresh limit (${subscription.limits.dailyRefreshLimit}/day on ${subscription.planName}) reached. Upgrade to Premium for 2x daily refresh.`,
    );
  }

  const trackers = await query<Row>(
    "SELECT * FROM company_trackers WHERE user_id = ? AND status = 'active'",
    [userId],
  );

  let trackersSynced = 0;
  let jobsUpserted = 0;
  let costMicro = 0;
  const warnings: string[] = [];

  for (const t of trackers) {
    try {
      const res = await syncSingleBoard(
        String(t.ats_provider),
        String(t.board_token),
        String(t.company_name),
      );
      trackersSynced += 1;
      jobsUpserted += res.jobsUpserted;
      costMicro += res.costMicro;
      await execute(
        'UPDATE company_trackers SET last_synced_at = UTC_TIMESTAMP(), last_error = NULL WHERE id = ?',
        [Number(t.id)],
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sync failed';
      warnings.push(`${String(t.company_name)}: ${message}`);
      await execute(
        'UPDATE company_trackers SET last_error = ? WHERE id = ?',
        [message.slice(0, 490), Number(t.id)],
      );
    }
  }

  // Also refresh one batched interest keyword search for Pro/Premium users
  if (subscription.planSlug === 'pro' || subscription.planSlug === 'premium') {
    const interests = await getInterests(userId);
    const primaryRole = interests.targetRoles[0] || interests.skills[0];
    if (primaryRole) {
      try {
        const searchRes = await runMarketSearch(userId, {
          keyword: primaryRole,
          location: interests.preferredLocations[0],
          remoteOnly: interests.workModes.includes('remote'),
        });
        jobsUpserted += searchRes.jobs.length;
        costMicro += searchRes.estimatedCostMicro;
        warnings.push(...searchRes.warnings);
      } catch (err) {
        warnings.push(err instanceof Error ? err.message : 'Market search refresh failed');
      }
    }
  }

  await recordUserUsage(userId, { trackerRefreshes: 1 });

  return { trackersSynced, jobsUpserted, estimatedCostMicro: costMicro, warnings };
}

export async function listExternalJobs(
  userId: number,
  queryParams: ExternalJobQuery,
): Promise<{ items: Row[]; meta: PageMeta; planSlug: PlanSlug }> {
  const subscription = await getUserSubscription(userId);
  const interests = await getInterests(userId);
  const page = parsePagination(queryParams);

  const allowedTiers: TierLevel[] =
    subscription.planSlug === 'premium'
      ? ['free', 'pro', 'premium']
      : subscription.planSlug === 'pro'
      ? ['free', 'pro']
      : ['free'];

  const conditions: string[] = [`tier_required IN (${allowedTiers.map(() => '?').join(', ')})`];
  const params: unknown[] = [...allowedTiers];

  if (queryParams.onlyTracked === 'true') {
    conditions.push(
      `EXISTS (
         SELECT 1 FROM company_trackers ct
         WHERE ct.user_id = ? AND ct.status = 'active'
           AND (LOWER(ct.company_name) = LOWER(external_jobs.company_name) OR ct.ats_provider = external_jobs.provider)
       )`,
    );
    params.push(userId);
  }

  if (queryParams.search) {
    conditions.push("(title LIKE ? ESCAPE '\\\\' OR company_name LIKE ? ESCAPE '\\\\' OR COALESCE(raw_summary, '') LIKE ? ESCAPE '\\\\')");
    const like = `%${escapeLike(queryParams.search)}%`;
    params.push(like, like, like);
  }
  if (queryParams.workMode) {
    conditions.push('work_mode = ?');
    params.push(queryParams.workMode);
  }
  if (queryParams.provider) {
    conditions.push('provider = ?');
    params.push(queryParams.provider);
  }
  if (queryParams.tier) {
    conditions.push('tier_required = ?');
    params.push(queryParams.tier);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const countRows = await query<Row>(`SELECT COUNT(*) AS total FROM external_jobs ${where}`, params);
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await query<Row>(
    `SELECT * FROM external_jobs ${where} ORDER BY COALESCE(posted_at, fetched_at) DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, page.limit, page.offset],
  );

  const interestKeywords = new Set(
    [...interests.targetRoles, ...interests.skills].map((s) => s.toLowerCase()),
  );

  const items = rows.map((row) => {
    let tags: string[] = [];
    if (Array.isArray(row.tags_json)) tags = row.tags_json.map(String);
    else if (typeof row.tags_json === 'string') {
      try {
        const p = JSON.parse(row.tags_json);
        if (Array.isArray(p)) tags = p.map(String);
      } catch {
        tags = [];
      }
    }
    const haystack = `${row.title} ${row.raw_summary ?? ''} ${tags.join(' ')}`.toLowerCase();
    const matchedKeywords = [...interestKeywords].filter((kw) => kw.length >= 2 && haystack.includes(kw));

    return {
      ...row,
      tags,
      matchedKeywords,
      isExternal: true,
    };
  });

  return { items, meta: buildPageMeta(page.page, page.limit, total), planSlug: subscription.planSlug };
}

export async function rankExternalJobsWithAi(userId: number): Promise<{ rankings: Array<{ id: number; score: number; reason: string }> }> {
  const subscription = await getUserSubscription(userId);
  if (subscription.planSlug !== 'premium') {
    throw new ApiError(403, 'AI match ranking of external jobs requires the Priority (Premium) plan', {
      upsellRequired: true,
    });
  }
  if (!isLlmConfigured()) {
    throw new ApiError(503, 'AI ranking is unavailable because LLM credentials are not configured');
  }

  const [profile, interests, listing] = await Promise.all([
    getFullProfile(userId),
    getInterests(userId),
    listExternalJobs(userId, { limit: 12, page: 1 }),
  ]);

  if (listing.items.length === 0) {
    return { rankings: [] };
  }

  const prompt = [
    'Rank these external job openings for the candidate from 0 to 100 based on their profile and interests.',
    `Target roles: ${interests.targetRoles.join(', ') || 'Not specified'}`,
    `Skills: ${[...interests.skills, ...profile.skills.map((s) => String(s.name))].join(', ') || 'None'}`,
    `Headline: ${profile.profile?.headline ?? 'Not set'}`,
    '',
    'Jobs:',
    JSON.stringify(
      listing.items.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company_name,
        location: j.location,
        workMode: j.work_mode,
      })),
    ),
    'Return JSON: { "rankings": [ { "id": number, "score": number, "reason": string } ] } sorted highest score first.',
  ].join('\n');

  const result = await generateJson<{ rankings?: Array<{ id: number; score: number; reason: string }> }>(prompt, {
    system: 'You are a concise technical recruiter. Output valid JSON only.',
    maxTokens: 900,
  });

  await recordUserUsage(userId, { aiRankings: 1 });
  return { rankings: Array.isArray(result.rankings) ? result.rankings : [] };
}

export async function runScheduledSync(triggerType: 'cron' | 'manual', triggeredBy?: number): Promise<Row> {
  const runRes = await execute(
    "INSERT INTO sync_runs (trigger_type, triggered_by, tier_scope, status) VALUES (?, ?, 'all', 'running')",
    [triggerType, triggeredBy ?? null],
  );
  const runId = Number(runRes.insertId);

  if (env.treg.killSwitch) {
    await execute(
      "UPDATE sync_runs SET status = 'skipped_kill_switch', finished_at = UTC_TIMESTAMP() WHERE id = ?",
      [runId],
    );
    const rows = await query<Row>('SELECT * FROM sync_runs WHERE id = ?', [runId]);
    return rows[0];
  }

  let sourcesCalled = 0;
  let jobsUpserted = 0;
  let estimatedCostMicro = 0;

  try {
    // 1. Deduplicate active ATS company boards across ALL users
    const boards = await query<Row>(
      `SELECT ats_provider, board_token, MAX(company_name) AS company_name
       FROM company_trackers
       WHERE status = 'active'
       GROUP BY ats_provider, board_token`,
    );

    for (const board of boards) {
      try {
        const res = await syncSingleBoard(
          String(board.ats_provider),
          String(board.board_token),
          String(board.company_name),
        );
        if (!res.fromCache) sourcesCalled += 1;
        jobsUpserted += res.jobsUpserted;
        estimatedCostMicro += res.costMicro;
      } catch {
        // Continue syncing remaining boards if one fails.
      }
    }

    // 2. Batch paid-tier users by shared primary role + location so we NEVER query per user
    const interestClusters = await query<Row>(
      `SELECT si.target_roles, si.preferred_locations, si.work_modes, us.plan_slug
       FROM seeker_interests si
       JOIN user_subscriptions us ON us.user_id = si.user_id
       WHERE us.plan_slug IN ('pro', 'premium') AND us.status = 'active'`,
    );

    const uniqueQueries = new Map<string, MarketSearchInput>();
    for (const row of interestClusters) {
      let roles: string[] = [];
      let locs: string[] = [];
      let modes: string[] = [];
      try {
        roles = JSON.parse(String(row.target_roles ?? '[]'));
        locs = JSON.parse(String(row.preferred_locations ?? '[]'));
        modes = JSON.parse(String(row.work_modes ?? '[]'));
      } catch {
        continue;
      }
      const kw = String(roles[0] ?? '').trim();
      if (!kw) continue;
      const loc = String(locs[0] ?? '').trim() || undefined;
      const remoteOnly = modes.includes('remote');
      const dedupeKey = `${kw.toLowerCase()}|${(loc ?? '').toLowerCase()}|${remoteOnly}`;
      if (!uniqueQueries.has(dedupeKey)) {
        uniqueQueries.set(dedupeKey, { keyword: kw, location: loc, remoteOnly });
      }
    }

    for (const queryInput of [...uniqueQueries.values()].slice(0, 5)) {
      const src = MARKET_SOURCES[0]; // Flat-rate RemoteOK ($0.00015) for batched cron
      const reqSpec = src.buildRequest(queryInput);
      const cacheKey = buildSearchCacheKey(src.sourceKey, reqSpec.body ?? {});
      if (await getCachedPayload(cacheKey)) continue;
      const cap = await checkGlobalAndSourceCaps(src.sourceKey);
      if (!cap.allowed) break;
      try {
        const res = await callTregEndpoint({ toolId: src.sourceKey, method: reqSpec.method, body: reqSpec.body });
        await recordSourceCall(src.sourceKey);
        const billed = res.costMicro > 0 ? res.costMicro : src.costMicro;
        estimatedCostMicro += billed;
        sourcesCalled += 1;
        await saveCachedPayload(cacheKey, src.provider, reqSpec.body ?? {}, res.raw, billed);
        const jobs = normalizeTregJobs(src.provider, 'pro', res.raw);
        jobsUpserted += await upsertExternalJobs(jobs);
      } catch {
        // Keep cron resilient.
      }
    }

    await execute(
      `UPDATE sync_runs
       SET status = 'completed', sources_called = ?, jobs_upserted = ?, estimated_cost_micro = ?, finished_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [sourcesCalled, jobsUpserted, estimatedCostMicro, runId],
    );
  } catch (err) {
    await execute(
      `UPDATE sync_runs
       SET status = 'failed', error_message = ?, sources_called = ?, jobs_upserted = ?, estimated_cost_micro = ?, finished_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [err instanceof Error ? err.message : 'Sync failed', sourcesCalled, jobsUpserted, estimatedCostMicro, runId],
    );
  }

  const rows = await query<Row>('SELECT * FROM sync_runs WHERE id = ?', [runId]);
  return rows[0];
}
