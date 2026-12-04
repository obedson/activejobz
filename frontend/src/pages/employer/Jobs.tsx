import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, buildQuery } from '../../lib/api';
import type { JobStatus } from '../../lib/types';
import { formatDate } from '../../lib/utils';
import Alert from '../../components/Alert';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/PageHeader';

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
}

const STATUS_OPTIONS: Array<{ value: JobStatus | ''; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'closed', label: 'Closed' },
  { value: 'archived', label: 'Archived' },
];

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600',
  published: 'bg-emerald-100 text-emerald-700',
  closed: 'bg-amber-100 text-amber-800',
  archived: 'bg-slate-200 text-slate-500',
};

export default function EmployerJobs() {
  const [jobs, setJobs] = useState<EmployerJob[]>([]);
  const [status, setStatus] = useState<JobStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = async (filter: JobStatus | '') => {
    setLoading(true);
    setError(null);
    try {
      const query = buildQuery({ status: filter || undefined, limit: 100 });
      const data = await api<JobsResponse>(`/employer/jobs${query}`);
      setJobs(data.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const remove = async (job: EmployerJob) => {
    if (!window.confirm(`Delete "${job.title}"? This cannot be undone.`)) return;
    setDeletingId(job.id);
    setError(null);
    setNotice(null);
    try {
      await api(`/employer/jobs/${job.id}`, { method: 'DELETE' });
      setNotice('Job deleted.');
      await load(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete job');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="My jobs"
        subtitle="Create, publish and manage your job listings."
        actions={<Link to="/employer/jobs/new" className="btn-primary">Post a job</Link>}
      />

      <div className="mb-6 flex items-center gap-2">
        <select
          className="input sm:w-48"
          value={status}
          onChange={(event) => setStatus(event.target.value as JobStatus | '')}
          aria-label="Filter by status"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value || 'all'} value={option.value}>{option.label}</option>
          ))}
        </select>
        <p className="text-sm text-slate-500">{jobs.length} job{jobs.length === 1 ? '' : 's'}</p>
      </div>

      {notice && <div className="mb-4"><Alert variant="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}

      {loading ? (
        <Spinner full />
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No jobs found"
          description={status ? 'No jobs with this status.' : 'Post your first job to start hiring.'}
          action={<Link to="/employer/jobs/new" className="btn-primary">Post a job</Link>}
        />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-slate-100">
            {jobs.map((job) => (
              <li key={job.id} className="px-5 py-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-slate-900">{job.title}</h3>
                      <span className={`badge ${STATUS_STYLES[job.status] ?? 'bg-slate-100 text-slate-600'}`}>
                        {job.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {job.city ? `${job.city}, ` : ''}{job.location ?? 'Remote / Unspecified'}
                      {job.published_at && ` - Posted ${formatDate(job.published_at)}`}
                      {' - '}
                      {job.applicantCount} applicant{job.applicantCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/employer/jobs/${job.id}/applicants`} className="btn-secondary px-3 py-1.5 text-xs">
                      Applicants
                    </Link>
                    <Link to={`/employer/jobs/${job.id}/edit`} className="btn-secondary px-3 py-1.5 text-xs">
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn-danger px-3 py-1.5 text-xs"
                      disabled={deletingId === job.id}
                      onClick={() => remove(job)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}