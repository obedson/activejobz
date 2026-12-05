import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import PageHeader from '../../components/PageHeader';
import Pagination from '../../components/Pagination';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import { ApiError, api, buildQuery, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { Application, ApplicationStatus, PageMeta } from '../../lib/types';
import { formatDate } from '../../lib/utils';

interface ApplicationsResponse {
  applications: Application[];
  meta: PageMeta;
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
  usePageTitle('My applications');
  const [applications, setApplications] = useState<Application[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<number | null>(null);
  const [confirmApp, setConfirmApp] = useState<Application | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQuery({
        status: status || undefined,
        search: search || undefined,
        page,
        limit: 10,
      });
      const data = await api<ApplicationsResponse>(`/applications${qs}`);
      setApplications(data.applications);
      setMeta(data.meta);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load applications'));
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

  const confirmWithdraw = async () => {
    if (!confirmApp) return;
    setWithdrawingId(confirmApp.id);
    setNotice(null);
    setActionError(null);
    try {
      await api(`/applications/${confirmApp.id}/withdraw`, { method: 'POST' });
      setConfirmApp(null);
      setNotice('Application withdrawn.');
      await load();
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setActionError(formatApiError(err, 'Could not withdraw application'));
      }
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
        <form onSubmit={submitSearch} className="flex flex-wrap items-center gap-2">
          <input
            className="input sm:w-56"
            placeholder="Search job or company"
            aria-label="Search applications"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <select
            className="input sm:w-44"
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value as ApplicationStatus | '');
            }}
            aria-label="Filter by status"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value || 'all'} value={option.value}>{option.label}</option>
            ))}
          </select>
          <button type="submit" className="btn-secondary">Search</button>
        </form>
        <p className="text-sm text-slate-600">
          {(meta?.total ?? applications.length)} application{(meta?.total ?? applications.length) === 1 ? '' : 's'}
        </p>
      </div>

      {notice && <div className="mb-4"><Alert variant="success">{notice}</Alert></div>}
      {actionError && <div className="mb-4"><Alert variant="error">{actionError}</Alert></div>}

      {loading ? (
        <Spinner full />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : applications.length === 0 ? (
        <EmptyState
          title="No applications found"
          description={status || search ? 'No applications match these filters.' : 'Apply to a job to see it here.'}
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
                    <p className="mt-0.5 text-xs text-slate-600">
                      {application.companyName ?? application.job?.company?.name ?? 'Company'}
                      {application.appliedAt && ` · Applied ${formatDate(application.appliedAt)}`}
                      {application.matchScore != null && ` · Match ${Math.round(application.matchScore * 100)}%`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={application.status} />
                    <Link to={`/applications/${application.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                      View
                    </Link>
                    {application.status !== 'hired' && (
                      <button
                        type="button"
                        className="btn-danger px-3 py-1.5 text-xs"
                        disabled={withdrawingId === application.id}
                        onClick={() => setConfirmApp(application)}
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {meta && <Pagination meta={meta} onPageChange={setPage} />}
        </div>
      )}

      <ConfirmModal
        open={confirmApp !== null}
        title="Withdraw application"
        message={confirmApp ? `Withdraw your application for "${confirmApp.jobTitle ?? 'this job'}"? This cannot be undone.` : ''}
        confirmLabel="Withdraw"
        busy={withdrawingId !== null}
        onConfirm={() => void confirmWithdraw()}
        onCancel={() => setConfirmApp(null)}
      />
    </div>
  );
}
