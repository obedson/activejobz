import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import { api, formatApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { usePageTitle } from '../../lib/useTitle';
import type {
  Application,
  DocumentItem,
  JobSummary,
  PageMeta,
  SeekerInterests,
  UserSubscriptionView,
} from '../../lib/types';
import { cx } from '../../lib/utils';

interface CompletenessResponse {
  percentage: number;
  missing: string[];
}

interface ApplicationsResponse {
  applications: Application[];
  meta: PageMeta;
}

interface SavedResponse {
  jobs: JobSummary[];
}

interface DocumentsResponse {
  documents: DocumentItem[];
}

const MISSING_LABELS: Record<string, string> = {
  name: 'your name',
  headline: 'a professional headline',
  summary: 'a profile summary',
  education: 'an education entry',
  experience: 'a work experience entry',
  skills: 'at least one skill',
};

export default function SeekerDashboard() {
  usePageTitle('Dashboard');
  const { user } = useAuth();
  const [completeness, setCompleteness] = useState<CompletenessResponse | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [totalApplications, setTotalApplications] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [documentCount, setDocumentCount] = useState(0);
  const [interests, setInterests] = useState<SeekerInterests | null>(null);
  const [subscription, setSubscription] = useState<UserSubscriptionView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [completenessData, applicationData, savedData, documentData, interestData, subData] = await Promise.all([
        api<CompletenessResponse>('/profile/completeness', { signal }),
        api<ApplicationsResponse>('/applications?limit=5', { signal }),
        api<SavedResponse>('/saved-jobs', { signal }),
        api<DocumentsResponse>('/documents', { signal }),
        api<{ interests: SeekerInterests }>('/interests', { signal }).catch(() => ({ interests: null })),
        api<{ subscription: UserSubscriptionView }>('/billing/subscription', { signal }).catch(() => ({ subscription: null })),
      ]);
      setCompleteness(completenessData);
      setApplications(applicationData.applications);
      setTotalApplications(applicationData.meta?.total ?? applicationData.applications.length);
      setSavedCount(savedData.jobs.length);
      setDocumentCount(documentData.documents.length);
      setInterests(interestData.interests);
      setSubscription(subData.subscription);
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
  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  const percentage = completeness?.percentage ?? 0;
  const headlineAndSummaryComplete =
    completeness != null &&
    !completeness.missing.includes('headline') &&
    !completeness.missing.includes('summary');

  const stats = [
    { label: 'Applications', value: totalApplications, to: '/applications' },
    { label: 'Saved jobs', value: savedCount, to: '/saved-jobs' },
    { label: 'Profile completeness', value: `${percentage}%`, to: '/profile' },
    { label: 'Documents', value: documentCount, to: '/documents' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back, {user?.firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">Here is what is happening with your job search.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/discover" className="btn-secondary">AI Job Search</Link>
          <Link to="/jobs" className="btn-primary">Find jobs</Link>
        </div>
      </div>

      {interests && !interests.onboardingCompleted && (
        <div className="mt-6">
          <Alert variant="info">
            Set your target roles, skills, locations, and work mode to unlock personalized AI job discovery.{' '}
            <Link to="/discover?tab=interests" className="font-semibold underline">
              Complete job preferences
            </Link>
          </Alert>
        </div>
      )}

      {completeness && completeness.missing.length > 0 && (
        <div className="mt-4">
          <Alert variant="warning">
            Your profile is {percentage}% complete. Add{' '}
            {completeness.missing.map((key) => MISSING_LABELS[key] ?? key).join(', ')} to improve your
            match score.{' '}
            <Link to="/profile" className="font-semibold underline">Complete profile</Link>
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

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card px-5 py-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent applications</h2>
            <Link to="/applications" className="text-sm font-medium text-brand-600 hover:text-brand-700">
              View all
            </Link>
          </div>
          <div className="mt-4">
            {applications.length === 0 ? (
              <EmptyState
                title="No applications yet"
                description="Apply to a job and track its status here."
                action={<Link to="/jobs" className="btn-primary">Browse jobs</Link>}
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {applications.map((application) => (
                  <li key={application.id}>
                    <Link to={`/applications/${application.id}`} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {application.jobTitle ?? application.job?.title ?? 'Job'}
                        </p>
                        <p className="truncate text-xs text-slate-600">
                          {application.companyName ?? application.job?.company?.name ?? 'Company'}
                          {application.matchScore != null && ` · Match ${Math.round(application.matchScore * 100)}%`}
                        </p>
                      </div>
                      <StatusBadge status={application.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <div className="space-y-6">
          <section className="card px-5 py-5">
            <h2 className="text-base font-semibold text-slate-900">Profile strength</h2>
            <div className="mt-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={cx('h-full rounded-full', percentage >= 80 ? 'bg-emerald-600' : percentage >= 40 ? 'bg-amber-500' : 'bg-rose-500')}
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-slate-600">{percentage}% complete</p>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-700">
              <li className="flex items-center justify-between">
                <span>CV uploaded</span>
                <span className={cx('font-medium', documentCount > 0 ? 'text-emerald-700' : 'text-slate-600')}>
                  {documentCount > 0 ? 'Yes' : 'No'}
                </span>
              </li>
              <li className="flex items-center justify-between">
                <span>Headline and summary</span>
                <span className={cx('font-medium', headlineAndSummaryComplete ? 'text-emerald-700' : 'text-slate-600')}>
                  {headlineAndSummaryComplete ? 'Complete' : 'In progress'}
                </span>
              </li>
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/profile" className="btn-secondary">Edit profile</Link>
              <Link to="/documents" className="btn-secondary">Manage documents</Link>
            </div>
          </section>

          {subscription && (
            <section className="card px-5 py-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">AI Discovery Plan</h2>
                  <p className="text-sm text-slate-600">
                    Current tier: <span className="font-semibold text-slate-900">{subscription.planName}</span>
                  </p>
                </div>
                <span className="badge bg-brand-50 text-brand-700 uppercase">{subscription.planSlug}</span>
              </div>
              <p className="mt-3 text-xs text-slate-600">
                Tracked boards: {subscription.usage.followedCompanies}
                {subscription.limits.maxFollowedCompanies != null ? ` / ${subscription.limits.maxFollowedCompanies}` : ' (unlimited)'}
                {' · '}
                Weekly market searches: {subscription.usage.weeklyMarketSearchesUsed}
                {subscription.limits.weeklyMarketSearches != null ? ` / ${subscription.limits.weeklyMarketSearches}` : ' (daily included)'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/discover" className="btn-primary">Open AI Job Search</Link>
                <Link to="/billing" className="btn-secondary">Manage plan</Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
