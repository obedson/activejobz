import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { toMysqlDatetime } from '../../utils/sql.js';

export type TierLevel = 'free' | 'pro' | 'premium';

export interface NormalizedExternalJob {
  provider: string;
  externalId: string;
  companyName: string;
  companyDomain: string | null;
  title: string;
  location: string | null;
  workMode: 'remote' | 'hybrid' | 'onsite' | 'unknown';
  employmentType: string | null;
  salaryText: string | null;
  sourceUrl: string;
  tierRequired: TierLevel;
  tags: string[];
  rawSummary: string | null;
  postedAt: string | null;
}

export interface TregCallResult {
  raw: unknown;
  costMicro: number;
  callId: string | null;
  servedBy: string | null;
}

function assertTregConfigured(): string {
  if (env.treg.killSwitch) {
    throw new ApiError(503, 'External job sync is temporarily paused by administrator');
  }
  if (!env.treg.token) {
    throw new ApiError(503, 'External job discovery is not configured. Set TREG_TOKEN on the server.');
  }
  return env.treg.token;
}

export async function callTregEndpoint(params: {
  toolId: string;
  method: 'GET' | 'POST';
  query?: Record<string, string | number | boolean | undefined>;
  body?: Record<string, unknown>;
  maxCostUsd?: string;
}): Promise<TregCallResult> {
  const token = assertTregConfigured();
  const url = new URL(`${env.treg.baseUrl}/call/${params.toolId}`);
  if (params.query) {
    for (const [k, v] of Object.entries(params.query)) {
      if (v !== undefined && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = {
    'X-Treg-Token': token,
  };
  if (params.method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }
  if (params.maxCostUsd) {
    headers['X-Treg-Route-Max-Cost'] = params.maxCostUsd;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(url.toString(), {
      method: params.method,
      headers,
      body: params.method === 'POST' ? JSON.stringify(params.body ?? {}) : undefined,
      signal: controller.signal,
    });

    const costHeader = response.headers.get('x-treg-cost-micro');
    const costMicro = costHeader ? Math.max(0, Number.parseInt(costHeader, 10) || 0) : 0;
    const callId = response.headers.get('x-treg-call-id');
    const servedBy = response.headers.get('x-treg-served-by');

    if (!response.ok) {
      const errText = await response.text();
      throw new ApiError(
        response.status === 402 || response.status === 429 ? 429 : 502,
        `Job source "${params.toolId}" returned ${response.status}: ${errText.slice(0, 200)}`,
      );
    }

    const raw = (await response.json()) as unknown;
    return { raw, costMicro, callId, servedBy };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(504, `Job source "${params.toolId}" timed out`);
    }
    throw new ApiError(502, `Job source "${params.toolId}" failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
  } finally {
    clearTimeout(timer);
  }
}

function inferWorkMode(raw: unknown): 'remote' | 'hybrid' | 'onsite' | 'unknown' {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('remote') || s === 'true') return 'remote';
  if (s.includes('hybrid')) return 'hybrid';
  if (s.includes('onsite') || s.includes('on-site') || s.includes('in-person')) return 'onsite';
  return 'unknown';
}

function summarize(text: unknown): string | null {
  if (!text) return null;
  const plain = String(text).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return null;
  return plain.length > 240 ? `${plain.slice(0, 237)}...` : plain;
}

function safeDate(value: unknown): string | null {
  if (typeof value === 'number') {
    const ms = value > 1e12 ? value : value * 1000;
    return toMysqlDatetime(new Date(ms).toISOString());
  }
  if (typeof value === 'string' && value.trim()) {
    return toMysqlDatetime(value);
  }
  return null;
}

export function normalizeTregJobs(
  provider: string,
  tierRequired: TierLevel,
  raw: unknown,
  fallbackCompany = 'Company',
): NormalizedExternalJob[] {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const output = (obj.output && typeof obj.output === 'object' ? obj.output : obj) as Record<string, unknown>;
  const dataObj = (output.data && typeof output.data === 'object' ? output.data : output) as Record<string, unknown>;

  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (Array.isArray(output.jobs)) list = output.jobs;
  else if (Array.isArray(output.rows)) list = output.rows;
  else if (Array.isArray(output.content)) list = output.content;
  else if (Array.isArray(dataObj.items)) list = dataObj.items;
  else if (Array.isArray(output.results)) list = output.results;

  const jobs: NormalizedExternalJob[] = [];

  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const title = String(item.title ?? item.text ?? item.name ?? '').trim();
    const sourceUrl = String(
      item.absolute_url ?? item.jobUrl ?? item.hostedUrl ?? item.url ?? item.apply_url ?? item.ref ?? '',
    ).trim();
    if (!title || !sourceUrl || !/^https?:\/\//i.test(sourceUrl)) continue;

    const externalId = String(
      item.id ?? item.shortcode ?? item.internal_job_id ?? sourceUrl,
    ).slice(0, 250);

    const locObj = item.location && typeof item.location === 'object' ? (item.location as Record<string, unknown>) : null;
    const cats = item.categories && typeof item.categories === 'object' ? (item.categories as Record<string, unknown>) : null;
    const compObj = item.company && typeof item.company === 'object' ? (item.company as Record<string, unknown>) : null;

    const location =
      (locObj ? String(locObj.name ?? locObj.city ?? '') : String(item.location ?? item.region ?? cats?.location ?? '')).trim() || null;

    let companyCandidate = item.company_name;
    if (companyCandidate == null || companyCandidate === '') {
      companyCandidate = typeof item.company === 'string' ? item.company : compObj?.name;
    }
    const companyName = String(companyCandidate ?? fallbackCompany).trim() || fallbackCompany;

    const workModeSignal = item.workplaceType ?? (item.isRemote || item.telecommuting ? 'remote' : '');
    let workMode = inferWorkMode(workModeSignal);
    if (workMode === 'unknown' && location) {
      workMode = inferWorkMode(location);
    }
    if (workMode === 'unknown' && (provider.includes('remoteok') || provider.includes('weworkremotely'))) {
      workMode = 'remote';
    }

    const salaryMin = Number(item.salary_min ?? 0);
    const salaryMax = Number(item.salary_max ?? 0);
    let salaryText: string | null = null;
    if (typeof item.salary === 'string' && item.salary.trim()) {
      salaryText = item.salary.trim().slice(0, 180);
    } else if (salaryMin > 0 || salaryMax > 0) {
      salaryText = salaryMax > salaryMin ? `$${salaryMin.toLocaleString()} - $${salaryMax.toLocaleString()}` : `$${(salaryMax || salaryMin).toLocaleString()}`;
    }

    const tagsRaw = Array.isArray(item.tags) ? item.tags.map(String).slice(0, 8) : [];
    if (cats?.department && !tagsRaw.includes(String(cats.department))) {
      tagsRaw.push(String(cats.department));
    }
    if (typeof item.department === 'string' && item.department && !tagsRaw.includes(item.department)) {
      tagsRaw.push(item.department);
    }
    if (typeof item.category === 'string' && item.category && !tagsRaw.includes(item.category)) {
      tagsRaw.push(item.category);
    }

    jobs.push({
      provider,
      externalId,
      companyName: companyName.slice(0, 200),
      companyDomain: null,
      title: title.slice(0, 255),
      location: location ? location.slice(0, 200) : null,
      workMode,
      employmentType: String(item.employmentType ?? cats?.commitment ?? item.jobType ?? item.type ?? '').trim().slice(0, 50) || null,
      salaryText,
      sourceUrl: sourceUrl.slice(0, 1000),
      tierRequired,
      tags: tagsRaw,
      rawSummary: summarize(item.descriptionPlain ?? item.summary ?? item.description),
      postedAt: safeDate(item.first_published ?? item.publishedAt ?? item.published ?? item.createdAt ?? item.date ?? item.releasedDate ?? item.createdUtc ?? item.updated_at),
    });
  }

  return jobs;
}
