import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import PageHeader from '../../components/PageHeader';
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
import { cx, formatDate } from '../../lib/utils';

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

export default function DiscoverJobs() {
  usePageTitle('AI Job Search');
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

  // Feed search & filters
  const [filterSearch, setFilterSearch] = useState('');
  const [filterMode, setFilterMode] = useState('');
  const [page, setPage] = useState(1);

  // Live market search form
  const [marketKeyword, setMarketKeyword] = useState('');
  const [marketLocation, setMarketLocation] = useState('');
  const [marketRemoteOnly, setMarketRemoteOnly] = useState(false);
  const [searchingMarket, setSearchingMarket] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rankingAi, setRankingAi] = useState(false);
  const [aiRanks, setAiRanks] = useState<Record<number, { score: number; reason: string }>>({});

  // Tracker form
  const [companyName, setCompanyName] = useState('');
  const [careersUrl, setCareersUrl] = useState('');
  const [resolutionPreview, setResolutionPreview] = useState<{
    supported: boolean;
    upsellRequired: boolean;
    reason: string;
  } | null>(null);
  const [savingTracker, setSavingTracker] = useState(false);
  const [confirmTracker, setConfirmTracker] = useState<CompanyTracker | null>(null);

  // Interests form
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="AI Job Search & Company Tracker"
        subtitle="Combine verified Active Jobs Zone vacancies with live company ATS boards and market-wide discovery."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {subscription && (
              <Link to="/billing" className="badge bg-brand-50 px-3 py-1.5 text-brand-700 hover:bg-brand-100">
                Plan: {subscription.planName} ({subscription.planSlug.toUpperCase()})
              </Link>
            )}
            <button type="button" className="btn-secondary" disabled={refreshing} onClick={() => void refreshBoards()}>
              {refreshing ? 'Refreshing...' : 'Refresh boards'}
            </button>
          </div>
        }
      />

      {notice && <div className="mb-4"><Alert variant="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}
      {upsellBanner && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>{upsellBanner}</p>
            <Link to="/billing" className="btn-primary shrink-0">Upgrade plan</Link>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200" role="tablist" aria-label="AI Job Search sections">
        {([
          { id: 'feed', label: 'Job Feed & Market Search' },
          { id: 'trackers', label: `Company Trackers (${trackers.length})` },
          { id: 'interests', label: 'Job Preferences & Interests' },
        ] as Array<{ id: Tab; label: string }>).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => switchTab(item.id)}
            className={cx(
              'rounded-t-lg px-4 py-2.5 text-sm font-semibold transition',
              tab === item.id
                ? 'border-b-2 border-brand-600 text-brand-700'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner full />
      ) : tab === 'feed' ? (
        <div className="space-y-6">
          <form onSubmit={runMarketSearch} className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Run live market search</h2>
                <p className="text-xs text-slate-600">
                  {subscription?.planSlug === 'free'
                    ? `Free teaser: ${subscription.usage.weeklyMarketSearchesUsed} of ${subscription.limits.weeklyMarketSearches ?? 5} weekly searches used.`
                    : subscription?.planSlug === 'pro'
                    ? 'Pro Market Search: RemoteOK, Indeed, WeWorkRemotely & HN Hiring.'
                    : 'Premium Priority: Pro boards + LinkedIn global & broad company search.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  disabled={rankingAi}
                  onClick={() => void rankWithAi()}
                >
                  {rankingAi ? 'Ranking...' : 'AI Rank Matches (Premium)'}
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                <label htmlFor="mkt-remote" className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    id="mkt-remote"
                    type="checkbox"
                    checked={marketRemoteOnly}
                    onChange={(e) => setMarketRemoteOnly(e.target.checked)}
                  />
                  Remote only
                </label>
                <button type="submit" className="btn-primary" disabled={searchingMarket}>
                  {searchingMarket ? 'Searching...' : 'Search external boards'}
                </button>
              </div>
            </div>
          </form>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <input
                className="input sm:w-56"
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
            <p className="text-sm text-slate-600">
              {meta?.total ?? externalJobs.length} external listing{(meta?.total ?? externalJobs.length) === 1 ? '' : 's'}
              {internalJobs.length > 0 && ` · ${internalJobs.length} Active Jobs Zone employer role${internalJobs.length === 1 ? '' : 's'}`}
            </p>
          </div>

          {internalJobs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                Active Jobs Zone Employer Vacancies
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {internalJobs.map((job) => (
                  <Link key={job.id} to={`/jobs/${job.id}`} className="card block p-4 transition hover:border-brand-500">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-slate-900">{job.title}</h3>
                        <p className="text-xs text-slate-600">{job.company?.name ?? job.companyName ?? 'Employer'}</p>
                      </div>
                      <span className="badge bg-brand-50 text-brand-700">Direct Apply</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {externalJobs.length === 0 ? (
            <EmptyState
              title="No external listings cached yet"
              description="Add a company board under Company Trackers or run a live market search above."
              action={
                <button type="button" className="btn-primary" onClick={() => switchTab('trackers')}>
                  Add company tracker
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                Tracked &amp; Discovered External Listings
              </h2>
              {externalJobs.map((job) => {
                const rank = aiRanks[job.id];
                return (
                  <article key={job.id} className="card p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900">{job.title}</h3>
                          <span className="badge bg-slate-100 text-slate-700">{job.provider}</span>
                          <span className="badge bg-indigo-50 text-indigo-700 uppercase">{job.tier_required}</span>
                          {rank && (
                            <span className="badge bg-emerald-100 text-emerald-800">
                              AI Fit: {Math.round(rank.score)}%
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-slate-700">
                          {job.company_name}
                          {job.location ? ` · ${job.location}` : ''}
                          {job.work_mode !== 'unknown' ? ` · ${job.work_mode}` : ''}
                          {job.salary_text ? ` · ${job.salary_text}` : ''}
                        </p>
                        {job.raw_summary && (
                          <p className="mt-2 text-xs leading-5 text-slate-600">{job.raw_summary}</p>
                        )}
                        {rank?.reason && (
                          <p className="mt-1 text-xs font-medium text-emerald-700">{rank.reason}</p>
                        )}
                        {job.matchedKeywords.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {job.matchedKeywords.map((kw) => (
                              <span key={kw} className="badge bg-emerald-50 text-emerald-700">
                                Matches: {kw}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <a
                        href={job.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary shrink-0 text-xs"
                      >
                        View original posting ↗
                      </a>
                    </div>
                  </article>
                );
              })}
              {meta && <Pagination meta={meta} onPageChange={setPage} />}
            </div>
          )}
        </div>
      ) : tab === 'trackers' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <form onSubmit={addCompanyTracker} className="card h-fit p-5 lg:col-span-1">
            <h2 className="text-base font-semibold text-slate-900">Follow a company careers board</h2>
            <p className="mt-1 text-xs text-slate-600">
              Free ATS detection supports Greenhouse, Ashby, SmartRecruiters, Lever, and Workable.
            </p>

            <div className="mt-4 space-y-3">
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

          <div className="lg:col-span-2">
            {trackers.length === 0 ? (
              <EmptyState
                title="No company trackers yet"
                description="Follow up to 10 companies free (unlimited on Pro & Premium) by pasting their Greenhouse, Ashby, Lever, SmartRecruiters, or Workable URL."
              />
            ) : (
              <div className="card overflow-hidden">
                <ul className="divide-y divide-slate-100">
                  {trackers.map((tracker) => (
                    <li key={tracker.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900">{tracker.company_name}</p>
                          <span className="badge bg-slate-100 text-slate-700">{tracker.ats_provider}</span>
                        </div>
                        <p className="truncate text-xs text-slate-600">{tracker.careers_url}</p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {tracker.last_synced_at ? `Last synced ${formatDate(tracker.last_synced_at)}` : 'Not synced yet'}
                          {tracker.last_error ? ` · Error: ${tracker.last_error}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Unfollow ${tracker.company_name}`}
                        className="btn-danger px-3 py-1.5 text-xs"
                        onClick={() => setConfirmTracker(tracker)}
                      >
                        Unfollow
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={saveInterests} className="card max-w-3xl p-6">
          <h2 className="text-lg font-semibold text-slate-900">Your AI job search interests</h2>
          <p className="mt-1 text-sm text-slate-600">
            Stored in your Active Jobs Zone account so daily refreshes and matches align with your goals.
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
                    className="badge bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-700"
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
                    className="badge bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-700"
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
                    className="badge bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-700"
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
                  <label key={mode} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={workModes.includes(mode)}
                      onChange={() => toggleWorkMode(mode)}
                    />
                    {mode === 'onsite' ? 'On site' : mode.charAt(0).toUpperCase() + mode.slice(1)}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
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

          <div className="mt-6 flex items-center gap-3">
            <button type="submit" className="btn-primary" disabled={savingInterests}>
              {savingInterests ? 'Saving...' : 'Save preferences'}
            </button>
            {interests?.onboardingCompleted && (
              <span className="text-xs font-medium text-emerald-700">Preferences active</span>
            )}
          </div>
        </form>
      )}

      {error && tab !== 'feed' && (
        <div className="mt-4">
          <ErrorState message={error} onRetry={() => void loadAll()} />
        </div>
      )}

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
