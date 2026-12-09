import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import MatchRing from '../../components/MatchRing';
import PageHeader from '../../components/PageHeader';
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
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/employer/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        Back to jobs
      </Link>

      <PageHeader title="Applicants" subtitle={jobTitle || 'Loading job...'} />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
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
            className="input min-w-0"
            placeholder="Search applicant name or email"
            aria-label="Search applicant name or email"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <button type="submit" className="btn-secondary shrink-0">Search</button>
        </form>
        <p className="text-sm font-medium text-on-surface-variant tabular-nums">
          {(meta?.total ?? applications.length)} applicant{(meta?.total ?? applications.length) === 1 ? '' : 's'}
        </p>
      </div>

      {loading ? (
        <Spinner full />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : applications.length === 0 ? (
        <EmptyState
          icon="groups"
          title="No applicants found"
          description={status || search ? 'Try clearing the filters.' : 'No one has applied to this job yet.'}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-outline-variant/60 md:hidden">
            {applications.map((application) => (
              <div key={application.id} className="space-y-3 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {application.matchScore != null && (
                      <MatchRing score={application.matchScore} label="" size="sm" />
                    )}
                    <div className="min-w-0">
                      <Link to={`/employer/applications/${application.id}`} className="block truncate font-display font-semibold text-on-surface hover:text-primary">
                        {application.seekerName ?? 'Applicant'}
                      </Link>
                      <p className="text-xs text-on-surface-variant">
                        Applied {formatDate(application.appliedAt)}
                      </p>
                    </div>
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
            <table className="min-w-full divide-y divide-outline-variant/70 text-sm">
              <thead className="bg-surface-container-low text-left text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                <tr>
                  <th className="px-5 py-3">Applicant</th>
                  <th className="px-5 py-3">Match</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Applied</th>
                  <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {applications.map((application) => (
                  <tr key={application.id} className="transition-colors hover:bg-surface-container-low/50">
                    <td className="px-5 py-3.5">
                      <Link to={`/employer/applications/${application.id}`} className="font-semibold text-on-surface hover:text-primary">
                        {application.seekerName ?? 'Applicant'}
                      </Link>
                      <p className="text-xs text-on-surface-variant">{application.jobTitle}</p>
                    </td>
                    <td className="px-5 py-3.5 text-on-surface tabular-nums">
                      {application.matchScore != null ? `${Math.round(application.matchScore * 100)}%` : '-'}
                    </td>
                    <td className="px-5 py-3.5"><StatusBadge status={application.status} /></td>
                    <td className="px-5 py-3.5 text-on-surface-variant">{formatDate(application.appliedAt)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <Link to={`/employer/applications/${application.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                        Review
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
