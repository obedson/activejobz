import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';
import type { Application, ApplicationStatus } from '../../lib/types';
import { formatDate } from '../../lib/utils';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import Alert from '../../components/Alert';

interface ApplicationsResponse {
  applications: Application[];
}

const STATUS_OPTIONS: Array<{ value: ApplicationStatus | ''; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'hired', label: 'Hired' },
];

export default function SeekerApplications() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<number | null>(null);

  const load = async (filter: ApplicationStatus | '') => {
    setLoading(true);
    setError(null);
    try {
      const query = filter ? `?status=${filter}&limit=100` : '?limit=100';
      const data = await api<ApplicationsResponse>(`/applications${query}`);
      setApplications(data.applications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const filter = (event: FormEvent) => {
    event.preventDefault();
    void load(status);
  };

  const withdraw = async (application: Application) => {
    if (!window.confirm(`Withdraw your application for "${application.jobTitle ?? 'this job'}"?`)) return;
    setWithdrawingId(application.id);
    setNotice(null);
    try {
      await api(`/applications/${application.id}/withdraw`, { method: 'POST' });
      setApplications((previous) => previous.filter((item) => item.id !== application.id));
      setNotice('Application withdrawn.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : 'Could not withdraw application');
    } finally {
      setWithdrawingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="My applications"
        subtitle="Track every role you have applied to."
        actions={<Link to="/jobs" className="btn-primary">Find jobs</Link>}
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={filter} className="flex items-center gap-2">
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
          <button type="submit" className="btn-secondary">Apply filter</button>
        </form>
        <p className="text-sm text-slate-500">{applications.length} application{applications.length === 1 ? '' : 's'}</p>
      </div>

      {notice && <div className="mb-4"><Alert variant="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}

      {loading ? (
        <Spinner full />
      ) : applications.length === 0 ? (
        <EmptyState
          title="No applications found"
          description={status ? 'No applications with this status.' : 'Apply to a job to see it here.'}
          action={<Link to="/jobs" className="btn-primary">Browse jobs</Link>}
        />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-slate-100">
            {applications.map((application) => (
              <li key={application.id} className="px-5 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link to={`/applications/${application.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:text-brand-700">
                      {application.jobTitle ?? application.job?.title ?? 'Job'}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {application.companyName ?? application.job?.company?.name ?? 'Company'}
                      {application.appliedAt && ` - Applied ${formatDate(application.appliedAt)}`}
                      {application.matchScore != null && ` - Match ${Math.round(application.matchScore * 100)}%`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={application.status} />
                    <Link to={`/applications/${application.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                      View
                    </Link>
                    {application.status !== 'hired' && (
                      <button
                        type="button"
                        className="btn-danger px-3 py-1.5 text-xs"
                        disabled={withdrawingId === application.id}
                        onClick={() => withdraw(application)}
                      >
                        Withdraw
                      </button>
                    )}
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