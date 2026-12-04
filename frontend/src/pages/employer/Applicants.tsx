import { FormEvent, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, buildQuery } from '../../lib/api';
import type { Application, ApplicationStatus } from '../../lib/types';
import { formatDate } from '../../lib/utils';
import Alert from '../../components/Alert';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';

interface ApplicantsResponse {
  applications: Application[];
}

interface JobTitle {
  job: { title: string };
}

const STATUS_OPTIONS: Array<{ value: ApplicationStatus | ''; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'hired', label: 'Hired' },
];

export default function EmployerApplicants() {
  const { jobId } = useParams<{ jobId: string }>();
  const [jobTitle, setJobTitle] = useState<string>('');
  const [applications, setApplications] = useState<Application[]>([]);
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      setLoading(true);
      setError(null);
      try {
        const jobData = await api<JobTitle>(`/employer/jobs/${jobId}`);
        if (cancelled) return;
        setJobTitle(jobData.job.title);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load job');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      setError(null);
      try {
        const query = buildQuery({ status: status || undefined, search: search || undefined, limit: 100 });
        const data = await api<ApplicantsResponse>(`/employer/jobs/${jobId}/applicants${query}`);
        if (cancelled) return;
        setApplications(data.applications);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load applicants');
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [jobId, status, search]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/employer/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">
        Back to jobs
      </Link>
      <div className="mt-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Applicants</h1>
        <p className="mt-1 text-sm text-slate-500">{jobTitle || 'Loading job...'}</p>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <select
          className="input sm:w-48"
          value={status}
          onChange={(event) => setStatus(event.target.value as ApplicationStatus | '')}
          aria-label="Filter by status"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value || 'all'} value={option.value}>{option.label}</option>
          ))}
        </select>
        <form onSubmit={submitSearch} className="flex flex-1 items-center gap-2">
          <input
            className="input"
            placeholder="Search applicant name or email"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </form>
        <p className="text-sm text-slate-500">{applications.length} applicant{applications.length === 1 ? '' : 's'}</p>
      </div>

      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}

      {loading ? (
        <Spinner full />
      ) : applications.length === 0 ? (
        <EmptyState
          title="No applicants found"
          description={status || search ? 'Try clearing the filters.' : 'No one has applied to this job yet.'}
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Applicant</th>
                <th className="px-5 py-3">Match</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Applied</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {applications.map((application) => (
                <tr key={application.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <Link to={`/employer/applications/${application.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                      {application.seekerName ?? 'Applicant'}
                    </Link>
                    <p className="text-xs text-slate-500">{application.jobTitle}</p>
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {application.matchScore != null ? `${Math.round(application.matchScore * 100)}%` : '-'}
                  </td>
                  <td className="px-5 py-3"><StatusBadge status={application.status} /></td>
                  <td className="px-5 py-3 text-slate-600">{formatDate(application.appliedAt)}</td>
                  <td className="px-5 py-3 text-right">
                    <Link to={`/employer/applications/${application.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}