import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import MatchRing from '../../components/MatchRing';
import PageHeader from '../../components/PageHeader';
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
    { label: 'Open jobs', value: company.open_jobs, to: '/employer/jobs', icon: 'work' },
    { label: 'Total applicants', value: totals.totalApplicants, to: '/employer/jobs', icon: 'groups' },
    { label: 'Shortlisted', value: totals.shortlisted, to: '/employer/jobs', icon: 'star' },
    { label: 'Hired', value: totals.hired, to: '/employer/jobs', icon: 'how_to_reg' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title={company.company_name || 'Your company'}
        subtitle="Hiring overview and applicant pipeline for your company."
        actions={
          <Link to="/employer/jobs/new" className="btn-primary">
            <Icon name="add" className="text-[18px]" />
            Post a job
          </Link>
        }
      />

      {!company.company_name && (
        <Alert variant="warning">
          Your company profile is incomplete. Employers must complete their company profile before posting jobs.{' '}
          <Link to="/employer/company" className="font-semibold underline">Complete company profile</Link>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.label} to={stat.to} className="card-interactive flex min-w-0 items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">{stat.label}</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-on-surface tabular-nums">{stat.value}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container text-primary">
              <Icon name={stat.icon} className="text-[22px]" />
            </div>
          </Link>
        ))}
      </div>

      <section className="card min-w-0 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 font-display text-base font-semibold text-on-surface">Recent applicants</h2>
          <Link to="/employer/jobs" className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:text-on-primary-fixed-variant">
            View all jobs →
          </Link>
        </div>
        <div className="mt-4">
          {recentApplications.length === 0 ? (
            <EmptyState
              icon="groups"
              title="No applicants yet"
              description="Publish a job to start receiving applications."
              action={<Link to="/employer/jobs/new" className="btn-primary">Post a job</Link>}
            />
          ) : (
            <ul className="divide-y divide-outline-variant/60">
              {recentApplications.map((applicant) => (
                <li key={applicant.id}>
                  <Link
                    to={`/employer/applications/${applicant.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-surface-container-low/70"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      {applicant.match_score != null && (
                        <MatchRing score={applicant.match_score} label="" size="sm" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {applicant.first_name} {applicant.last_name}
                        </p>
                        <p className="truncate text-xs text-on-surface-variant">{applicant.job_title}</p>
                      </div>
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
