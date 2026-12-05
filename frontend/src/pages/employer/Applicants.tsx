import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Pagination from '../../components/Pagination';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import { ApiError, api, buildQuery, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { Application, ApplicationStatus, PageMeta } from '../../lib/types';
import { formatDate } from '../../lib/utils';

interface ApplicantsResponse {
  applications: Application[];
  meta: PageMeta;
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
  const { id } = useParams<{ id: string }>();
  const jobId = Number(id);
  const validId = Number.isInteger(jobId) && jobId > 0;

  const [jobTitle, setJobTitle] = useState<string>('');
  const [applications, setApplications] = useState<Application[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(validId);
  const [notFound, setNotFound] = useState(!validId);
  const [error, setError] = useState<string | null>(null);

  usePageTitle(jobTitle ? `Applicants · ${jobTitle}` : 'Applicants');

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadAll = useCallback(async () => {
    if (!validId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const qs = buildQuery({
        status: status || undefined,
        search: search || undefined,
        page,
        limit: 10,
      });
      const [jobData, applicantsData] = await Promise.all([
        api<JobTitle>(`/employer/jobs/${jobId}`),
        api<ApplicantsResponse>(`/employer/jobs/${jobId}/applicants${qs}`),
      ]);
      setJobTitle(jobData.job.title);
      setApplications(applicantsData.applications);
      setMeta(applicantsData.meta);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(formatApiError(err, 'Failed to load applicants'));
    } finally {
      setLoading(false);
    }
  }, [validId, jobId, status, search, page]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState title="Job not found" message="This job does not exist or belongs to another employer." />
        <div className="mt-4 text-center">
          <Link to="/employer/jobs" className="btn-secondary">Back to jobs</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/employer/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">
        Back to jobs
      </Link>
      <div className="mt-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Applicants</h1>
        <p className="mt-1 text-sm text-slate-600">{jobTitle || 'Loading job...'}</p>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <select
          className="input sm:w-48"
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
        <form onSubmit={submitSearch} className="flex flex-1 items-center gap-2">
          <input
            className="input"
            placeholder="Search applicant name or email"
            aria-label="Search applicant name or email"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
        </form>
        <p className="text-sm text-slate-600">
          {(meta?.total ?? applications.length)} applicant{(meta?.total ?? applications.length) === 1 ? '' : 's'}
        </p>
      </div>

      {loading ? (
        <Spinner full />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : applications.length === 0 ? (
        <EmptyState
          title="No applicants found"
          description={status || search ? 'Try clearing the filters.' : 'No one has applied to this job yet.'}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-slate-100 md:hidden">
            {applications.map((application) => (
              <div key={application.id} className="space-y-2 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link to={`/employer/applications/${application.id}`} className="font-semibold text-slate-900 hover:text-brand-700">
                      {application.seekerName ?? 'Applicant'}
                    </Link>
                    <p className="text-xs text-slate-600">
                      Applied {formatDate(application.appliedAt)}
                      {application.matchScore != null && ` · Match ${Math.round(application.matchScore * 100)}%`}
                    </p>
                  </div>
                  <StatusBadge status={application.status} />
                </div>
                <Link to={`/employer/applications/${application.id}`} className="btn-secondary inline-flex px-3 py-1.5 text-xs">
                  Review applicant
                </Link>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                      <p className="text-xs text-slate-600">{application.jobTitle}</p>
                    </td>
                    <td className="px-5 py-3 text-slate-700">
                      {application.matchScore != null ? `${Math.round(application.matchScore * 100)}%` : '-'}
                    </td>
                    <td className="px-5 py-3"><StatusBadge status={application.status} /></td>
                    <td className="px-5 py-3 text-slate-700">{formatDate(application.appliedAt)}</td>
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

          {meta && <Pagination meta={meta} onPageChange={setPage} />}
        </div>
      )}
    </div>
  );
}
