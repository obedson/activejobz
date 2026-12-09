import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import PageHeader from '../../components/PageHeader';
import Pagination from '../../components/Pagination';
import Spinner from '../../components/Spinner';
import { api, buildQuery, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { JobStatus, PageMeta } from '../../lib/types';
import { formatDate } from '../../lib/utils';

interface EmployerJob {
  id: number;
  title: string;
  status: JobStatus;
  location: string | null;
  city: string | null;
  published_at: string | null;
  applicantCount: number;
  applicantsByStatus: Record<string, number>;
}

interface JobsResponse {
  jobs: EmployerJob[];
  meta: PageMeta;
}

const STATUS_OPTIONS: Array<{ value: JobStatus | ''; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'closed', label: 'Closed' },
  { value: 'archived', label: 'Archived' },
];

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-surface-container text-on-surface-variant',
  published: 'bg-tertiary-fixed/50 text-on-tertiary-fixed-variant',
  closed: 'bg-amber-100 text-amber-800',
  archived: 'bg-surface-container-highest text-on-surface-variant',
};

export default function EmployerJobs() {
  usePageTitle('My jobs');
  const [jobs, setJobs] = useState<EmployerJob[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [status, setStatus] = useState<JobStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmJob, setConfirmJob] = useState<EmployerJob | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const query = buildQuery({
        status: status || undefined,
        search: search || undefined,
        page,
        limit: 10,
      });
      const data = await api<JobsResponse>(`/employer/jobs${query}`);
      setJobs(data.jobs);
      setMeta(data.meta);
    } catch (err) {
      setLoadError(formatApiError(err, 'Failed to load jobs'));
    } finally {
      setLoading(false);
    }
  }, [status, search, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const changeStatus = async (job: EmployerJob, nextStatus: JobStatus) => {
    setBusyId(job.id);
    setActionError(null);
    setNotice(null);
    try {
      await api(`/employer/jobs/${job.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(`"${job.title}" marked as ${nextStatus}.`);
      await load();
    } catch (err) {
      setActionError(formatApiError(err, 'Could not update job status'));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!confirmJob) return;
    setBusyId(confirmJob.id);
    setActionError(null);
    setNotice(null);
    try {
      await api(`/employer/jobs/${confirmJob.id}`, { method: 'DELETE' });
      setConfirmJob(null);
      setNotice('Job deleted.');
      await load();
    } catch (err) {
      setActionError(formatApiError(err, 'Could not delete job'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="My jobs"
        subtitle="Create, publish, close, and manage your job listings."
        actions={
          <Link to="/employer/jobs/new" className="btn-primary">
            <Icon name="add" className="text-[18px]" />
            Post a job
          </Link>
        }
      />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={submitSearch} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <input
            className="input sm:w-56"
            placeholder="Search job title"
            aria-label="Search my jobs"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <select
            className="input sm:w-44"
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value as JobStatus | '');
            }}
            aria-label="Filter by status"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value || 'all'} value={option.value}>{option.label}</option>
            ))}
          </select>
          <button type="submit" className="btn-secondary">Search</button>
        </form>
        <p className="text-sm font-medium text-on-surface-variant tabular-nums">
          {(meta?.total ?? jobs.length)} job{(meta?.total ?? jobs.length) === 1 ? '' : 's'}
        </p>
      </div>

      {notice && <Alert variant="success">{notice}</Alert>}
      {actionError && <Alert variant="error">{actionError}</Alert>}

      {loading ? (
        <Spinner full />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon="work_history"
          title="No jobs found"
          description={status || search ? 'No jobs match these filters.' : 'Post your first job to start hiring.'}
          action={<Link to="/employer/jobs/new" className="btn-primary">Post a job</Link>}
        />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-outline-variant/60">
            {jobs.map((job) => (
              <li key={job.id} className="px-5 py-4 transition-colors hover:bg-surface-container-low/40">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-display text-sm font-semibold text-on-surface">{job.title}</h3>
                      <span className={`badge uppercase ${STATUS_STYLES[job.status] ?? 'bg-surface-container text-on-surface-variant'}`}>
                        {job.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-on-surface-variant tabular-nums">
                      {job.city ? `${job.city}, ` : ''}{job.location ?? 'Remote / Unspecified'}
                      {job.published_at && ` · Posted ${formatDate(job.published_at)}`}
                      {' · '}
                      {job.applicantCount} applicant{job.applicantCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/employer/jobs/${job.id}/applicants`}
                      aria-label={`View applicants for ${job.title}`}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Applicants ({job.applicantCount})
                    </Link>
                    <Link
                      to={`/employer/jobs/${job.id}/edit`}
                      aria-label={`Edit ${job.title}`}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Edit
                    </Link>
                    {job.status === 'published' && (
                      <button
                        type="button"
                        aria-label={`Close ${job.title}`}
                        className="btn-secondary px-3 py-1.5 text-xs"
                        disabled={busyId === job.id}
                        onClick={() => void changeStatus(job, 'closed')}
                      >
                        Close
                      </button>
                    )}
                    {(job.status === 'draft' || job.status === 'closed') && (
                      <button
                        type="button"
                        aria-label={`Publish ${job.title}`}
                        className="btn-secondary px-3 py-1.5 text-xs"
                        disabled={busyId === job.id}
                        onClick={() => void changeStatus(job, 'published')}
                      >
                        Publish
                      </button>
                    )}
                    {job.status !== 'archived' && (
                      <button
                        type="button"
                        aria-label={`Archive ${job.title}`}
                        className="btn-secondary px-3 py-1.5 text-xs"
                        disabled={busyId === job.id}
                        onClick={() => void changeStatus(job, 'archived')}
                      >
                        Archive
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${job.title}`}
                      className="btn-danger px-3 py-1.5 text-xs"
                      disabled={busyId === job.id}
                      onClick={() => setConfirmJob(job)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {meta && <Pagination meta={meta} onPageChange={setPage} />}
        </div>
      )}

      <ConfirmModal
        open={confirmJob !== null}
        title="Delete job listing"
        message={confirmJob ? `Delete "${confirmJob.title}"? Jobs with existing applicants should be closed or archived instead.` : ''}
        confirmLabel="Delete"
        busy={busyId !== null}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmJob(null)}
      />
    </div>
  );
}
