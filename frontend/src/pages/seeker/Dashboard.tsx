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
    { label: 'Applications', value: totalApplications, to: '/applications', icon: 'assignment_turned_in' },
    { label: 'Saved jobs', value: savedCount, to: '/saved-jobs', icon: 'bookmark' },
    { label: 'Profile strength', value: `${percentage}%`, to: '/profile', icon: 'person_check' },
    { label: 'Documents', value: documentCount, to: '/documents', icon: 'folder_open' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title={`Welcome back, ${user?.firstName ?? ''}`.trim()}
        subtitle="Here is an overview of your job search, profile readiness, and AI discovery."
        actions={
          <>
            <Link to="/discover" className="btn-secondary">
              <Icon name="auto_awesome" className="text-[18px] text-secondary" />
              AI Job Search
            </Link>
            <Link to="/jobs" className="btn-primary">
              <Icon name="search" className="text-[18px]" />
              Find jobs
            </Link>
          </>
        }
      />

      {interests && !interests.onboardingCompleted && (
        <Alert variant="info">
          Set your target roles, skills, locations, and work mode to unlock personalized AI job discovery.{' '}
          <Link to="/discover?tab=interests" className="font-semibold text-primary underline">
            Complete job preferences
          </Link>
        </Alert>
      )}

      {completeness && completeness.missing.length > 0 && (
        <Alert variant="warning">
          Your profile is {percentage}% complete. Add{' '}
          {completeness.missing.map((key) => MISSING_LABELS[key] ?? key).join(', ')} to improve your match score.{' '}
          <Link to="/profile" className="font-semibold underline">Complete profile</Link>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card min-w-0 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 font-display text-base font-semibold text-on-surface">Recent applications</h2>
            <Link to="/applications" className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:text-on-primary-fixed-variant">
              View all →
            </Link>
          </div>
          <div className="mt-4">
            {applications.length === 0 ? (
              <EmptyState
                icon="work_outline"
                title="No applications yet"
                description="Apply to a job and track its status here."
                action={<Link to="/jobs" className="btn-primary">Browse jobs</Link>}
              />
            ) : (
              <ul className="divide-y divide-outline-variant/60">
                {applications.map((application) => (
                  <li key={application.id}>
                    <Link
                      to={`/applications/${application.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-surface-container-low/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {application.jobTitle ?? application.job?.title ?? 'Job'}
                        </p>
                        <p className="truncate text-xs text-on-surface-variant">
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

        <div className="min-w-0 space-y-6">
          <section className="card p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-on-surface">Profile strength</h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Keep your structured CV complete for higher employer match scores.
                </p>
              </div>
              <MatchRing score={percentage} label="" size="sm" />
            </div>

            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
              <div
                className={cx(
                  'h-full rounded-full transition-all duration-300',
                  percentage >= 80 ? 'bg-tertiary' : percentage >= 40 ? 'bg-primary-container' : 'bg-error',
                )}
                style={{ width: `${percentage}%` }}
              />
            </div>

            <ul className="mt-4 space-y-2.5 text-sm">
              <li className="flex items-center justify-between">
                <span className="text-on-surface-variant">CV uploaded</span>
                <span className={cx('font-semibold', documentCount > 0 ? 'text-tertiary' : 'text-on-surface-variant')}>
                  {documentCount > 0 ? 'Yes' : 'No'}
                </span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-on-surface-variant">Headline and summary</span>
                <span className={cx('font-semibold', headlineAndSummaryComplete ? 'text-tertiary' : 'text-on-surface-variant')}>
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
            <section className="card p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-on-surface">AI Discovery Plan</h2>
                  <p className="text-sm text-on-surface-variant">
                    Current tier: <span className="font-semibold text-on-surface">{subscription.planName}</span>
                  </p>
                </div>
                <span className="badge bg-primary-fixed text-on-primary-fixed uppercase">
                  {subscription.planSlug}
                </span>
              </div>
              <p className="mt-3 text-xs text-on-surface-variant tabular-nums">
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
