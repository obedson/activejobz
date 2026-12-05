import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import { api, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { ApplicationStatus } from '../../lib/types';

interface DashboardResponse {
  company: {
    company_name: string;
    company_slug: string;
    open_jobs: number;
    total_jobs: number;
  };
  totals: {
    totalApplicants: number;
    shortlisted: number;
    underReview: number;
    hired: number;
  };
  recentApplications: Array<{
    id: number;
    status: ApplicationStatus;
    applied_at: string;
    match_score: number | null;
    job_title: string;
    job_id: number;
    first_name: string;
    last_name: string;
  }>;
}

export default function EmployerDashboard() {
  usePageTitle('Employer dashboard');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api<DashboardResponse>('/employer/dashboard', { signal });
      setData(result);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(formatApiError(err, 'Failed to load dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) return <Spinner full />;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error ?? 'Failed to load dashboard'} onRetry={() => void load()} />
      </div>
    );
  }

  const { company, totals, recentApplications } = data;

  const stats = [
    { label: 'Open jobs', value: company.open_jobs, to: '/employer/jobs' },
    { label: 'Total applicants', value: totals.totalApplicants, to: '/employer/jobs' },
    { label: 'Shortlisted', value: totals.shortlisted, to: '/employer/jobs' },
    { label: 'Hired', value: totals.hired, to: '/employer/jobs' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{company.company_name || 'Your company'}</h1>
          <p className="mt-1 text-sm text-slate-600">Hiring overview for your company.</p>
        </div>
        <Link to="/employer/jobs/new" className="btn-primary">Post a job</Link>
      </div>

      {!company.company_name && (
        <div className="mt-6">
          <Alert variant="warning">
            Your company profile is incomplete. Employers must complete their company profile before
            posting jobs.{' '}
            <Link to="/employer/company" className="font-semibold underline">Complete company profile</Link>
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.label} to={stat.to} className="card px-5 py-4 transition hover:border-brand-500">
            <p className="text-sm text-slate-600">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{stat.value}</p>
          </Link>
        ))}
      </div>

      <section className="card mt-6 px-5 py-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Recent applicants</h2>
          <Link to="/employer/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">
            View all jobs
          </Link>
        </div>
        <div className="mt-4">
          {recentApplications.length === 0 ? (
            <EmptyState
              title="No applicants yet"
              description="Publish a job to start receiving applications."
              action={<Link to="/employer/jobs/new" className="btn-primary">Post a job</Link>}
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentApplications.map((applicant) => (
                <li key={applicant.id}>
                  <Link
                    to={`/employer/applications/${applicant.id}`}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {applicant.first_name} {applicant.last_name}
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        {applicant.job_title}
                        {applicant.match_score != null && ` · Match ${Math.round(applicant.match_score * 100)}%`}
                      </p>
                    </div>
                    <StatusBadge status={applicant.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
