import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import JobCard from '../../components/JobCard';
import PageHeader from '../../components/PageHeader';
import Pagination from '../../components/Pagination';
import Spinner from '../../components/Spinner';
import { ApiError, api, buildQuery, formatApiError } from '../../lib/api';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '../../lib/analytics';
import { useAuth } from '../../lib/auth';
import { usePageTitle } from '../../lib/useTitle';
import type { JobSummary, PageMeta } from '../../lib/types';

interface JobsResponse {
  jobs: JobSummary[];
  meta: PageMeta;
}

const EMPLOYMENT_OPTIONS = [
  { value: 'full_time', label: 'Full time' },
  { value: 'part_time', label: 'Part time' },
  { value: 'contract', label: 'Contract' },
  { value: 'internship', label: 'Internship' },
  { value: 'temporary', label: 'Temporary' },
];

const MODE_OPTIONS = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On site' },
];

export default function Jobs() {
  usePageTitle('Jobs');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [form, setForm] = useState({
    search: searchParams.get('search') ?? '',
    location: searchParams.get('location') ?? '',
    employmentType: searchParams.get('employmentType') ?? '',
    workMode: searchParams.get('workMode') ?? '',
  });
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [toggleBusy, setToggleBusy] = useState<number | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  useEffect(() => {
    setForm({
      search: searchParams.get('search') ?? '',
      location: searchParams.get('location') ?? '',
      employmentType: searchParams.get('employmentType') ?? '',
      workMode: searchParams.get('workMode') ?? '',
    });
  }, [searchParams]);

  const loadJobs = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const query = buildQuery({
        search: searchParams.get('search') ?? undefined,
        location: searchParams.get('location') ?? undefined,
        employmentType: searchParams.get('employmentType') ?? undefined,
        workMode: searchParams.get('workMode') ?? undefined,
        page: searchParams.get('page') ?? undefined,
        limit: 10,
      });
      const data = await api<JobsResponse>(`/jobs${query}`, { signal });
      setJobs(data.jobs);
      setMeta(data.meta);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(formatApiError(err, 'Failed to load jobs'));
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    const controller = new AbortController();
    void loadJobs(controller.signal);
    return () => controller.abort();
  }, [loadJobs]);

  useEffect(() => {
    if (user?.role !== 'job_seeker') return;
    api<{ jobs: JobSummary[] }>('/saved-jobs')
      .then((data) => setSavedIds(new Set(data.jobs.map((job) => job.id))))
      .catch(() => undefined);
  }, [user]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams();
    if (form.search.trim()) next.set('search', form.search.trim());
    if (form.location.trim()) next.set('location', form.location.trim());
    if (form.employmentType) next.set('employmentType', form.employmentType);
    if (form.workMode) next.set('workMode', form.workMode);
    setSearchParams(next);
  };

  const clearFilters = () => {
    setForm({ search: '', location: '', employmentType: '', workMode: '' });
    setSearchParams(new URLSearchParams());
  };

  const toggleSave = async (jobId: number) => {
    setToggleBusy(jobId);
    setToggleError(null);
    try {
      const result = await api<{ saved: boolean }>(`/saved-jobs/${jobId}/toggle`, { method: 'POST' });
      if (result.saved) {
        trackAnalyticsEvent(ANALYTICS_EVENTS.JOB_SAVED, { job_id: jobId });
      }
      setSavedIds((previous) => {
        const nextSet = new Set(previous);
        if (result.saved) nextSet.add(jobId);
        else nextSet.delete(jobId);
        return nextSet;
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
        return;
      }
      setToggleError(formatApiError(err, 'Could not save job'));
    } finally {
      setToggleBusy(null);
    }
  };

  const resultCount = meta ? `${meta.total} result${meta.total === 1 ? '' : 's'}` : '';

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Jobs"
        subtitle="Search open roles from verified Active Jobz employers."
        actions={
          user?.role === 'job_seeker' ? (
            <Link to="/discover" className="btn-secondary">
              <Icon name="auto_awesome" className="text-[18px] text-secondary" />
              AI Job Search &amp; Tracked Boards
            </Link>
          ) : undefined
        }
      />

      <form onSubmit={submit} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-1">
          <label className="label" htmlFor="keyword">Keyword</label>
          <input
            id="keyword"
            className="input"
            placeholder="Title, skill or company"
            value={form.search}
            onChange={(event) => setForm((prev) => ({ ...prev, search: event.target.value }))}
          />
        </div>
        <div>
          <label className="label" htmlFor="location">Location</label>
          <input
            id="location"
            className="input"
            placeholder="City or state"
            value={form.location}
            onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
          />
        </div>
        <div>
          <label className="label" htmlFor="employmentType">Employment type</label>
          <select
            id="employmentType"
            className="input"
            value={form.employmentType}
            onChange={(event) => setForm((prev) => ({ ...prev, employmentType: event.target.value }))}
          >
            <option value="">Any</option>
            {EMPLOYMENT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="workMode">Work mode</label>
          <select
            id="workMode"
            className="input"
            value={form.workMode}
            onChange={(event) => setForm((prev) => ({ ...prev, workMode: event.target.value }))}
          >
            <option value="">Any</option>
            {MODE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn-primary flex-1">
            <Icon name="search" className="text-[18px]" />
            Search
          </button>
          <button type="button" onClick={clearFilters} className="btn-secondary">Clear</button>
        </div>
      </form>

      {toggleError && <Alert variant="error">{toggleError}</Alert>}

      <div>
        {loading ? (
          <Spinner full />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadJobs()} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon="search_off"
            title="No jobs found"
            description="Try different keywords or clear the filters."
            action={<button type="button" onClick={clearFilters} className="btn-secondary">Clear filters</button>}
          />
        ) : (
          <>
            <p className="mb-3 text-sm font-medium text-on-surface-variant tabular-nums">{resultCount}</p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  footer={
                    user?.role === 'job_seeker' ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          className="btn-secondary px-3 py-1.5 text-xs"
                          disabled={toggleBusy === job.id}
                          onClick={() => void toggleSave(job.id)}
                        >
                          <Icon name="bookmark" className="text-[15px]" filled={savedIds.has(job.id)} />
                          {savedIds.has(job.id) ? 'Saved' : 'Save job'}
                        </button>
                        <Link to={`/jobs/${job.id}`} className="text-xs font-semibold text-primary hover:text-on-primary-fixed-variant">
                          Direct Apply →
                        </Link>
                      </div>
                    ) : undefined
                  }
                />
              ))}
            </div>
            {meta && (
              <div className="card mt-6 overflow-hidden">
                <Pagination
                  meta={meta}
                  onPageChange={(nextPage) => {
                    const next = new URLSearchParams(searchParams);
                    next.set('page', String(nextPage));
                    setSearchParams(next);
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
