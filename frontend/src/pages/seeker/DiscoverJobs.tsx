import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import MatchRing from '../../components/MatchRing';
import Pagination from '../../components/Pagination';
import Spinner from '../../components/Spinner';
import { ApiError, api, buildQuery, formatApiError } from '../../lib/api';
import type {
  CompanyTracker,
  ExternalJob,
  JobSummary,
  PageMeta,
  SeekerInterests,
  UserSubscriptionView,
  WorkMode,
} from '../../lib/types';
import { usePageTitle } from '../../lib/useTitle';
import { WORK_MODE_LABELS, cx, formatDate, formatMoney, providerLabel } from '../../lib/utils';

type Tab = 'feed' | 'trackers' | 'interests';

const SUGGESTED_ROLES = ['Frontend Engineer', 'Backend Engineer', 'Full-Stack Developer', 'Product Designer', 'Data Analyst', 'DevOps Engineer'];
const SUGGESTED_SKILLS = ['TypeScript', 'React', 'Node.js', 'MySQL', 'Python', 'Docker', 'AWS', 'Tailwind CSS'];
const SUGGESTED_LOCATIONS = ['Remote', 'Lagos', 'Abuja', 'London', 'United States'];

function parseTagList(raw: string): string[] {
  return [...new Set(raw.split(',').map((item) => item.trim()).filter(Boolean))];
}

function addChip(current: string, chip: string): string {
  const list = parseTagList(current);
  if (!list.some((item) => item.toLowerCase() === chip.toLowerCase())) {
    list.push(chip);
  }
  return list.join(', ');
}

function meterPct(used: number, limit: number | null): number {
  if (limit === null || limit <= 0) return used > 0 ? 100 : 12;
  return Math.min(100, Math.round((used / limit) * 100));
}

export default function DiscoverJobs() {
  usePageTitle('AI Job Search Hub');
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as Tab) || 'feed';
  const [tab, setTab] = useState<Tab>(['feed', 'trackers', 'interests'].includes(initialTab) ? initialTab : 'feed');

  const [subscription, setSubscription] = useState<UserSubscriptionView | null>(null);
  const [externalJobs, setExternalJobs] = useState<ExternalJob[]>([]);
  const [internalJobs, setInternalJobs] = useState<JobSummary[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [trackers, setTrackers] = useState<CompanyTracker[]>([]);
  const [interests, setInterests] = useState<SeekerInterests | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [upsellBanner, setUpsellBanner] = useState<string | null>(null);

  const [filterSearch, setFilterSearch] = useState('');
  const [filterMode, setFilterMode] = useState('');
  const [page, setPage] = useState(1);

  const [marketKeyword, setMarketKeyword] = useState('');
  const [marketLocation, setMarketLocation] = useState('');
  const [marketRemoteOnly, setMarketRemoteOnly] = useState(false);
  const [searchingMarket, setSearchingMarket] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rankingAi, setRankingAi] = useState(false);
  const [aiRanks, setAiRanks] = useState<Record<number, { score: number; reason: string }>>({});

  const [companyName, setCompanyName] = useState('');
  const [careersUrl, setCareersUrl] = useState('');
  const [resolutionPreview, setResolutionPreview] = useState<{
    supported: boolean;
    upsellRequired: boolean;
    reason: string;
  } | null>(null);
  const [savingTracker, setSavingTracker] = useState(false);
  const [confirmTracker, setConfirmTracker] = useState<CompanyTracker | null>(null);

  const [rolesText, setRolesText] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [locationsText, setLocationsText] = useState('');
  const [workModes, setWorkModes] = useState<WorkMode[]>([]);
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [salaryCurrency, setSalaryCurrency] = useState('NGN');
  const [savingInterests, setSavingInterests] = useState(false);

  const switchTab = (next: Tab) => {
    setTab(next);
    setSearchParams(next === 'feed' ? {} : { tab: next });
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const extQs = buildQuery({
        search: filterSearch || undefined,
        workMode: filterMode || undefined,
        page,
        limit: 10,
      });
      const intQs = buildQuery({
        search: filterSearch || undefined,
        workMode: filterMode && filterMode !== 'unknown' ? filterMode : undefined,
        limit: 4,
      });

      const [subData, extData, intData, trackerData, interestData] = await Promise.all([
        api<{ subscription: UserSubscriptionView }>('/billing/subscription'),
        api<{ jobs: ExternalJob[]; meta: PageMeta }>(`/external-jobs${extQs}`),
        api<{ jobs: JobSummary[] }>(`/jobs${intQs}`),
        api<{ trackers: CompanyTracker[] }>('/trackers'),
        api<{ interests: SeekerInterests }>('/interests'),
      ]);

      setSubscription(subData.subscription);
      setExternalJobs(extData.jobs);
      setMeta(extData.meta);
      setInternalJobs(intData.jobs);
      setTrackers(trackerData.trackers);
      setInterests(interestData.interests);

      setRolesText(interestData.interests.targetRoles.join(', '));
      setSkillsText(interestData.interests.skills.join(', '));
      setLocationsText(interestData.interests.preferredLocations.join(', '));
      setWorkModes(interestData.interests.workModes);
      setSalaryMin(interestData.interests.salaryMin != null ? String(interestData.interests.salaryMin) : '');
      setSalaryMax(interestData.interests.salaryMax != null ? String(interestData.interests.salaryMax) : '');
      setSalaryCurrency(interestData.interests.salaryCurrency || 'NGN');

      if (!marketKeyword && interestData.interests.targetRoles[0]) {
        setMarketKeyword(interestData.interests.targetRoles[0]);
      }
    } catch (err) {
      setError(formatApiError(err, 'Failed to load AI job discovery'));
    } finally {
      setLoading(false);
    }
  }, [filterSearch, filterMode, page, marketKeyword]);

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSearch, filterMode, page]);

  const runMarketSearch = async (event: FormEvent) => {
    event.preventDefault();
    if (!marketKeyword.trim()) return;
    setSearchingMarket(true);
    setError(null);
    setNotice(null);
    setUpsellBanner(null);
    try {
      const res = await api<{
        jobs: unknown[];
        sourcesQueried: string[];
        cacheHits: number;
        warnings: string[];
      }>('/external-jobs/search', {
        method: 'POST',
        body: {
          keyword: marketKeyword.trim(),
          location: marketLocation.trim() || undefined,
          remoteOnly: marketRemoteOnly,
        },
      });
      setNotice(
        `Found ${res.jobs.length} listings from ${res.sourcesQueried.join(', ') || 'configured boards'}${res.cacheHits > 0 ? ` (${res.cacheHits} cached)` : ''}.${res.warnings.length ? ` Notes: ${res.warnings.join('; ')}` : ''}`,
      );
      setPage(1);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && (err.details as { upsellRequired?: boolean })?.upsellRequired) {
        setUpsellBanner(err.message);
      } else {
        setError(formatApiError(err, 'Market search failed'));
      }
    } finally {
      setSearchingMarket(false);
    }
  };

  const refreshBoards = async () => {
    setRefreshing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ trackersSynced: number; jobsUpserted: number; warnings: string[] }>(
        '/external-jobs/refresh',
        { method: 'POST' },
      );
      setNotice(
        `Synced ${res.trackersSynced} company board(s), updated ${res.jobsUpserted} listing(s).${res.warnings.length ? ` Warnings: ${res.warnings.join('; ')}` : ''}`,
      );
      await loadAll();
    } catch (err) {
      setError(formatApiError(err, 'Refresh failed'));
    } finally {
      setRefreshing(false);
    }
  };

  const rankWithAi = async () => {
    setRankingAi(true);
    setError(null);
    setUpsellBanner(null);
    try {
      const res = await api<{ rankings: Array<{ id: number; score: number; reason: string }> }>(
        '/external-jobs/rank',
        { method: 'POST' },
      );
      const map: Record<number, { score: number; reason: string }> = {};
      for (const item of res.rankings) {
        map[item.id] = { score: item.score, reason: item.reason };
      }
      setAiRanks(map);
      setNotice('AI match scores applied to your top external listings.');
    } catch (err) {
      if (err instanceof ApiError && (err.details as { upsellRequired?: boolean })?.upsellRequired) {
        setUpsellBanner(err.message);
      } else {
        setError(formatApiError(err, 'AI ranking failed'));
      }
    } finally {
      setRankingAi(false);
    }
  };

  const detectAts = async () => {
    if (!careersUrl.trim()) return;
    setError(null);
    try {
      const res = await api<{ resolution: { supported: boolean; upsellRequired: boolean; reason: string } }>(
        '/trackers/resolve',
        { method: 'POST', body: { careersUrl: careersUrl.trim() } },
      );
      setResolutionPreview(res.resolution);
    } catch (err) {
      setError(formatApiError(err, 'Could not inspect URL'));
    }
  };

  const addCompanyTracker = async (event: FormEvent) => {
    event.preventDefault();
    setSavingTracker(true);
    setError(null);
    setNotice(null);
    setUpsellBanner(null);
    try {
      await api('/trackers', {
        method: 'POST',
        body: { companyName: companyName.trim(), careersUrl: careersUrl.trim() },
      });
      setCompanyName('');
      setCareersUrl('');
      setResolutionPreview(null);
      setNotice('Company board added! Click "Refresh boards" to fetch open roles.');
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && (err.details as { upsellRequired?: boolean })?.upsellRequired) {
        setUpsellBanner(err.message);
      } else {
        setError(formatApiError(err, 'Could not add tracker'));
      }
    } finally {
      setSavingTracker(false);
    }
  };

  const confirmDeleteTracker = async () => {
    if (!confirmTracker) return;
    try {
      await api(`/trackers/${confirmTracker.id}`, { method: 'DELETE' });
      setConfirmTracker(null);
      setNotice('Company tracker removed.');
      await loadAll();
    } catch (err) {
      setError(formatApiError(err, 'Could not remove tracker'));
    }
  };

  const saveInterests = async (event: FormEvent) => {
    event.preventDefault();
    setSavingInterests(true);
    setError(null);
    setNotice(null);
    try {
      await api('/interests', {
        method: 'PUT',
        body: {
          targetRoles: parseTagList(rolesText),
          skills: parseTagList(skillsText),
          preferredLocations: parseTagList(locationsText),
          workModes,
          salaryMin: salaryMin ? Number(salaryMin) : null,
          salaryMax: salaryMax ? Number(salaryMax) : null,
          salaryCurrency: salaryCurrency.trim().toUpperCase() || 'NGN',
          onboardingCompleted: true,
        },
      });
      setNotice('Job preferences saved to your profile.');
      await loadAll();
    } catch (err) {
      setError(formatApiError(err, 'Could not save preferences'));
    } finally {
      setSavingInterests(false);
    }
  };

  const toggleWorkMode = (mode: WorkMode) => {
    setWorkModes((prev) => (prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]));
  };

  const lastSynced = trackers
    .map((t) => t.last_synced_at)
    .filter((v): v is string => Boolean(v))
    .sort()
    .pop();

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header + Tier Badge + Usage Meters (Stitch AI Job Search Hub) */}
      <section className="card flex flex-col gap-5 p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-2xl font-bold tracking-tight text-on-surface sm:text-[28px]">
                AI Job Search Hub
              </h1>
              {subscription && (
                <Link
                  to="/billing"
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary-fixed px-3 py-1 text-xs font-semibold text-on-primary-fixed transition-colors hover:bg-primary-fixed-dim"
                >
                  <Icon name="verified" className="text-[14px]" filled />
                  {subscription.planName} Plan
                </Link>
              )}
            </div>
            <p className="mt-1 text-sm text-on-surface-variant">
              Verified Active Jobz employer roles paired with tracked ATS boards and market discovery.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {lastSynced && (
              <span className="text-xs text-on-surface-variant">
                Last synced {formatDate(lastSynced)}
              </span>
            )}
            <button
              type="button"
              className="btn-secondary"
              disabled={refreshing}
              onClick={() => void refreshBoards()}
            >
              <Icon name="sync" className={cx('text-[18px]', refreshing && 'animate-spin')} />
              {refreshing ? 'Refreshing...' : 'Refresh boards'}
            </button>
          </div>
        </div>

        {subscription && (
          <div className="grid grid-cols-1 gap-4 border-t border-outline-variant/80 pt-4 md:grid-cols-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-on-surface-variant">Tracked Companies</span>
                <span className="text-on-surface tabular-nums">
                  {subscription.usage.followedCompanies}
                  {subscription.limits.maxFollowedCompanies != null
                    ? ` / ${subscription.limits.maxFollowedCompanies}`
                    : ' (Unlimited)'}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full bg-primary-container transition-all duration-300"
                  style={{ width: `${meterPct(subscription.usage.followedCompanies, subscription.limits.maxFollowedCompanies)}%` }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-on-surface-variant">Weekly Market Searches</span>
                <span className="text-on-surface tabular-nums">
                  {subscription.limits.weeklyMarketSearches != null
                    ? `${subscription.usage.weeklyMarketSearchesUsed} / ${subscription.limits.weeklyMarketSearches}`
                    : `${subscription.usage.todayMarketSearches} today (Included)`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full bg-primary-container transition-all duration-300"
                  style={{
                    width: `${
                      subscription.limits.weeklyMarketSearches != null
                        ? meterPct(subscription.usage.weeklyMarketSearchesUsed, subscription.limits.weeklyMarketSearches)
                        : 100
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-on-surface-variant">Daily Board Refreshes</span>
                <span className="text-on-surface tabular-nums">
                  {subscription.usage.todayTrackerRefreshes} / {subscription.limits.dailyRefreshLimit}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full bg-primary-container transition-all duration-300"
                  style={{ width: `${meterPct(subscription.usage.todayTrackerRefreshes, subscription.limits.dailyRefreshLimit)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {subscription && subscription.planSlug !== 'premium' && (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-primary-fixed bg-surface-container-low px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <Icon name="bolt" className="text-[20px] text-primary" filled />
              <p className="text-xs text-on-surface sm:text-sm">
                {subscription.planSlug === 'free' ? (
                  <>
                    Want unlimited company trackers and daily market search?{' '}
                    <span className="font-semibold">Upgrade to Pro or Premium</span>.
                  </>
                ) : (
                  <>
                    Unlock LinkedIn global search, 2x daily syncs, and{' '}
                    <span className="font-semibold">LongCat AI Fit Ranking on Premium</span>.
                  </>
                )}
              </p>
            </div>
            <Link to="/billing" className="btn-secondary shrink-0 self-start px-3 py-1.5 text-xs sm:self-auto">
              Upgrade Plan
            </Link>
          </div>
        )}
      </section>

      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}
      {upsellBanner && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="alert">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Icon name="workspace_premium" className="mt-0.5 text-[20px] text-amber-700" />
              <p>{upsellBanner}</p>
            </div>
            <Link to="/billing" className="btn-primary shrink-0">Upgrade plan</Link>
          </div>
        </div>
      )}

      {/* 3-Tab Hub Navigation */}
      <div
        className="flex items-center gap-6 overflow-x-auto border-b border-outline-variant"
        role="tablist"
        aria-label="AI Job Search sections"
      >
        {([
          { id: 'feed', label: 'Job Feed & Market Search', icon: 'travel_explore' },
          { id: 'trackers', label: `Company Trackers (${trackers.length})`, icon: 'corporate_fare' },
          { id: 'interests', label: 'Job Preferences & Interests', icon: 'tune' },
        ] as Array<{ id: Tab; label: string; icon: string }>).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => switchTab(item.id)}
            className={cx(
              'inline-flex items-center gap-2 whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors',
              tab === item.id
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface',
            )}
          >
            <Icon name={item.icon} className="text-[18px]" />
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner full />
      ) : tab === 'feed' ? (
        <div className="animate-fade-in space-y-6">
          <form onSubmit={runMarketSearch} className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-on-surface">Run live market search</h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {subscription?.planSlug === 'free'
                    ? `Free teaser: ${subscription.usage.weeklyMarketSearchesUsed} of ${subscription.limits.weeklyMarketSearches ?? 5} weekly searches used.`
                    : subscription?.planSlug === 'pro'
                    ? 'Pro Market Search: RemoteOK, Indeed, WeWorkRemotely & HN Hiring.'
                    : 'Premium Priority: Pro boards + LinkedIn global & broad company search.'}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary text-xs"
                disabled={rankingAi}
                onClick={() => void rankWithAi()}
              >
                <Icon name="auto_awesome" className="text-[16px] text-secondary" />
                {rankingAi ? 'Ranking...' : 'AI Rank Matches (Premium)'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2">
                <label className="label" htmlFor="mkt-keyword">Role or skill keyword</label>
                <input
                  id="mkt-keyword"
                  className="input"
                  required
                  minLength={2}
                  placeholder="e.g. React TypeScript, Backend Engineer"
                  value={marketKeyword}
                  onChange={(e) => setMarketKeyword(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="mkt-location">Location (optional)</label>
                <input
                  id="mkt-location"
                  className="input"
                  placeholder="e.g. Remote, London, Lagos"
                  value={marketLocation}
                  onChange={(e) => setMarketLocation(e.target.value)}
                />
              </div>
              <div className="flex flex-col justify-end gap-2">
                <label htmlFor="mkt-remote" className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
                  <input
                    id="mkt-remote"
                    type="checkbox"
                    className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary-container"
                    checked={marketRemoteOnly}
                    onChange={(e) => setMarketRemoteOnly(e.target.checked)}
                  />
                  Remote only
                </label>
                <button type="submit" className="btn-primary" disabled={searchingMarket}>
                  <Icon name="search" className="text-[18px]" />
                  {searchingMarket ? 'Searching...' : 'Search external boards'}
                </button>
              </div>
            </div>
          </form>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <input
                className="input sm:w-60"
                placeholder="Filter saved results"
                aria-label="Filter discovered jobs"
                value={filterSearch}
                onChange={(e) => {
                  setPage(1);
                  setFilterSearch(e.target.value);
                }}
              />
              <select
                className="input sm:w-40"
                aria-label="Filter by work mode"
                value={filterMode}
                onChange={(e) => {
                  setPage(1);
                  setFilterMode(e.target.value);
                }}
              >
                <option value="">All modes</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On site</option>
              </select>
            </div>
            <p className="text-sm text-on-surface-variant tabular-nums">
              {meta?.total ?? externalJobs.length} external listing{(meta?.total ?? externalJobs.length) === 1 ? '' : 's'}
              {internalJobs.length > 0 && ` · ${internalJobs.length} Active Jobz role${internalJobs.length === 1 ? '' : 's'}`}
            </p>
          </div>

          {internalJobs.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Active Jobz Employer Vacancies
                </h2>
                <Link
                  to="/jobs"
                  className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:text-on-primary-fixed-variant"
                >
                  View all vacancies →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {internalJobs.map((job) => {
                  const company = job.company?.name ?? job.companyName ?? 'Employer';
                  return (
                    <article key={job.id} className="card-interactive flex min-w-0 flex-col justify-between gap-4 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div
                            aria-hidden="true"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low font-display text-sm font-bold text-primary"
                          >
                            {company.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate font-display text-base font-semibold text-on-surface">{job.title}</h3>
                            <p className="truncate text-xs text-on-surface-variant">
                              {company}
                              {job.location ? ` · ${job.location}` : ''}
                              {job.work_mode ? ` (${WORK_MODE_LABELS[job.work_mode]})` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="badge shrink-0 bg-tertiary-fixed/40 text-on-tertiary-fixed-variant">
                          Direct Employer
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/60 pt-3">
                        <span className="min-w-0 text-xs font-medium text-on-surface-variant tabular-nums">
                          {formatMoney(job.salary_min, job.salary_max, job.salary_currency)}
                        </span>
                        <Link to={`/jobs/${job.id}`} className="btn-primary shrink-0 px-3.5 py-1.5 text-xs">
                          Direct Apply
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {externalJobs.length === 0 ? (
            <EmptyState
              icon="travel_explore"
              title="No external listings cached yet"
              description="Add a company board under Company Trackers or run a live market search above."
              action={
                <button type="button" className="btn-primary" onClick={() => switchTab('trackers')}>
                  Add company tracker
                </button>
              }
            />
          ) : (
            <section className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Tracked &amp; Discovered External Listings
              </h2>
              <div className="space-y-3">
                {externalJobs.map((job) => {
                  const rank = aiRanks[job.id];
                  return (
                    <article key={job.id} className="card-interactive flex min-w-0 flex-col gap-4 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex min-w-0 flex-1 items-start gap-3.5">
                          <div
                            aria-hidden="true"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low font-display text-base font-bold text-secondary"
                          >
                            {job.company_name.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="break-words font-display text-base font-semibold text-on-surface">{job.title}</h3>
                              <span className="badge bg-surface-container text-on-surface-variant">{providerLabel(job.provider)}</span>
                              <span className="badge bg-secondary-fixed text-on-secondary-fixed-variant uppercase">
                                {job.tier_required}
                              </span>
                            </div>
                            <p className="mt-1 break-words text-sm text-on-surface-variant">
                              {job.company_name}
                              {job.location ? ` · ${job.location}` : ''}
                              {job.work_mode !== 'unknown' ? ` · ${job.work_mode}` : ''}
                              {job.salary_text ? ` · ${job.salary_text}` : ''}
                            </p>
                          </div>
                        </div>

                        {rank && <MatchRing score={rank.score} />}
                      </div>

                      {job.raw_summary && (
                        <p className="break-words text-xs leading-5 text-on-surface-variant">{job.raw_summary}</p>
                      )}
                      {rank?.reason && (
                        <p className="break-words rounded-lg bg-tertiary-fixed/25 px-3 py-2 text-xs font-medium text-on-tertiary-fixed-variant">
                          {rank.reason}
                        </p>
                      )}

                      {job.matchedKeywords.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {job.matchedKeywords.map((kw) => (
                            <span key={kw} className="badge bg-primary-fixed/60 text-on-primary-fixed-variant">
                              Matches: {kw}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/60 pt-3">
                        <span className="text-xs text-on-surface-variant">
                          Discovered {formatDate(job.fetched_at)}
                        </span>
                        <a
                          href={job.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:text-on-primary-fixed-variant"
                        >
                          <span>View original posting</span>
                          <Icon name="open_in_new" className="text-[16px]" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
              {meta && (
                <div className="card overflow-hidden">
                  <Pagination meta={meta} onPageChange={setPage} />
                </div>
              )}
            </section>
          )}
        </div>
      ) : tab === 'trackers' ? (
        <div className="animate-fade-in grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={addCompanyTracker} className="card h-fit min-w-0 p-6 lg:col-span-1">
            <h2 className="font-display text-base font-semibold text-on-surface">Follow a company careers board</h2>
            <p className="mt-1 text-xs text-on-surface-variant">
              Free ATS detection supports Greenhouse, Ashby, SmartRecruiters, Lever, and Workable.
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="label" htmlFor="tr-company">Company name</label>
                <input
                  id="tr-company"
                  className="input"
                  required
                  placeholder="e.g. Discord, Ramp, Spotify"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="tr-url">Careers board URL</label>
                <input
                  id="tr-url"
                  type="url"
                  className="input"
                  required
                  placeholder="https://job-boards.greenhouse.io/discord"
                  value={careersUrl}
                  onChange={(e) => {
                    setCareersUrl(e.target.value);
                    setResolutionPreview(null);
                  }}
                />
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn-secondary flex-1 text-xs" onClick={() => void detectAts()}>
                  Detect ATS
                </button>
                <button type="submit" className="btn-primary flex-1 text-xs" disabled={savingTracker}>
                  {savingTracker ? 'Adding...' : 'Follow board'}
                </button>
              </div>
              {resolutionPreview && (
                <Alert variant={resolutionPreview.supported ? 'success' : 'warning'}>
                  {resolutionPreview.reason}
                </Alert>
              )}
            </div>
          </form>

          <div className="min-w-0 lg:col-span-2">
            {trackers.length === 0 ? (
              <EmptyState
                icon="corporate_fare"
                title="No company trackers yet"
                description="Follow up to 10 companies free (unlimited on Pro & Premium) by pasting their Greenhouse, Ashby, Lever, SmartRecruiters, or Workable URL."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {trackers.map((tracker) => (
                  <div key={tracker.id} className="card flex min-w-0 flex-col justify-between gap-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-display text-base font-semibold text-on-surface">
                            {tracker.company_name}
                          </h3>
                          <span className="badge bg-surface-container text-on-surface-variant">
                            {tracker.ats_provider}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-on-surface-variant">{tracker.careers_url}</p>
                      </div>
                      <span
                        className={cx(
                          'badge shrink-0',
                          tracker.last_error
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-tertiary-fixed/40 text-on-tertiary-fixed-variant',
                        )}
                      >
                        {tracker.last_error ? 'Attention' : 'Active'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-outline-variant/60 pt-3">
                      <span className="truncate text-xs text-on-surface-variant">
                        {tracker.last_synced_at ? `Synced ${formatDate(tracker.last_synced_at)}` : 'Not synced yet'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Unfollow ${tracker.company_name}`}
                        className="btn-danger px-3 py-1 text-xs"
                        onClick={() => setConfirmTracker(tracker)}
                      >
                        Unfollow
                      </button>
                    </div>
                    {tracker.last_error && (
                      <p className="break-words text-xs text-error">Error: {tracker.last_error}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={saveInterests} className="card animate-fade-in max-w-3xl p-6">
          <h2 className="font-display text-lg font-semibold text-on-surface">Job Preferences &amp; Interests</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Stored in your Active Jobz account so daily refreshes and matches align with your goals.
          </p>

          <div className="mt-5 space-y-5">
            <div>
              <label className="label" htmlFor="int-roles">Target roles / titles (comma-separated)</label>
              <input
                id="int-roles"
                className="input"
                placeholder="Frontend Engineer, Full-Stack Developer"
                value={rolesText}
                onChange={(e) => setRolesText(e.target.value)}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SUGGESTED_ROLES.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setRolesText((prev) => addChip(prev, chip))}
                    className="badge bg-surface-container-low text-on-surface-variant transition-colors hover:bg-primary-fixed hover:text-on-primary-fixed"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label" htmlFor="int-skills">Key skills (comma-separated)</label>
              <input
                id="int-skills"
                className="input"
                placeholder="TypeScript, React, Node.js, MySQL"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SUGGESTED_SKILLS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSkillsText((prev) => addChip(prev, chip))}
                    className="badge bg-surface-container-low text-on-surface-variant transition-colors hover:bg-primary-fixed hover:text-on-primary-fixed"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label" htmlFor="int-locations">Preferred locations (comma-separated)</label>
              <input
                id="int-locations"
                className="input"
                placeholder="Remote, Lagos, London"
                value={locationsText}
                onChange={(e) => setLocationsText(e.target.value)}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SUGGESTED_LOCATIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setLocationsText((prev) => addChip(prev, chip))}
                    className="badge bg-surface-container-low text-on-surface-variant transition-colors hover:bg-primary-fixed hover:text-on-primary-fixed"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="label">Preferred work modes</span>
              <div className="flex flex-wrap gap-3">
                {(['remote', 'hybrid', 'onsite'] as WorkMode[]).map((mode) => (
                  <label
                    key={mode}
                    className={cx(
                      'inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                      workModes.includes(mode)
                        ? 'border-primary bg-primary-fixed/50 text-on-primary-fixed'
                        : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary-container"
                      checked={workModes.includes(mode)}
                      onChange={() => toggleWorkMode(mode)}
                    />
                    {WORK_MODE_LABELS[mode]}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="int-sal-min">Min salary</label>
                <input
                  id="int-sal-min"
                  type="number"
                  min={0}
                  className="input"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="int-sal-max">Max salary</label>
                <input
                  id="int-sal-max"
                  type="number"
                  min={0}
                  className="input"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="int-currency">Currency</label>
                <input
                  id="int-currency"
                  maxLength={3}
                  className="input"
                  value={salaryCurrency}
                  onChange={(e) => setSalaryCurrency(e.target.value.toUpperCase())}
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary" disabled={savingInterests}>
              {savingInterests ? 'Saving...' : 'Save preferences'}
            </button>
            {interests?.onboardingCompleted && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-tertiary">
                <Icon name="check_circle" className="text-[16px]" filled />
                Preferences active
              </span>
            )}
          </div>
        </form>
      )}

      {error && tab !== 'feed' && <ErrorState message={error} onRetry={() => void loadAll()} />}

      <ConfirmModal
        open={confirmTracker !== null}
        title="Unfollow company board"
        message={confirmTracker ? `Stop tracking "${confirmTracker.company_name}"?` : ''}
        confirmLabel="Unfollow"
        onConfirm={() => void confirmDeleteTracker()}
        onCancel={() => setConfirmTracker(null)}
      />
    </div>
  );
}
