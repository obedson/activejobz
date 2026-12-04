import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Application, DocumentItem, JobSummary } from '../../lib/types';
import { cx } from '../../lib/utils';
import Alert from '../../components/Alert';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';

interface CompletenessResponse {
  percentage: number;
  missing: string[];
}

interface ApplicationsResponse {
  applications: Application[];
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
  const { user } = useAuth();
  const [completeness, setCompleteness] = useState<CompletenessResponse | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [documentCount, setDocumentCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      setLoading(true);
      setError(null);
      try {
        const [completenessData, applicationData, savedData, documentData] = await Promise.all([
          api<CompletenessResponse>('/profile/completeness'),
          api<ApplicationsResponse>('/applications?limit=5'),
          api<SavedResponse>('/saved-jobs'),
          api<DocumentsResponse>('/documents'),
        ]);
        if (cancelled) return;
        setCompleteness(completenessData);
        setApplications(applicationData.applications);
        setSavedCount(savedData.jobs.length);
        setDocumentCount(documentData.documents.length);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <Spinner full />;
  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const percentage = completeness?.percentage ?? 0;

  const stats = [
    { label: 'Applications', value: applications.length, to: '/applications' },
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
          <p className="mt-1 text-sm text-slate-500">Here is what is happening with your job search.</p>
        </div>
        <Link to="/jobs" className="btn-primary">Find jobs</Link>
      </div>

      {completeness && completeness.missing.length > 0 && (
        <div className="mt-6">
          <Alert variant="warning">
            Your profile is {percentage}% complete. Add{' '}
            {completeness.missing.map((key) => MISSING_LABELS[key] ?? key).join(', ')} to improve your
            match score.{' '}
            <Link to="/profile" className="font-medium underline">Complete profile</Link>
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.label} to={stat.to} className="card px-5 py-4 transition hover:border-brand-500">
            <p className="text-sm text-slate-500">{stat.label}</p>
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
                        <p className="truncate text-xs text-slate-500">
                          {application.companyName ?? application.job?.company?.name ?? 'Company'}
                          {application.matchScore != null && ` - Match ${Math.round(application.matchScore * 100)}%`}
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

        <section className="card px-5 py-5">
          <h2 className="text-base font-semibold text-slate-900">Profile strength</h2>
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={cx('h-full rounded-full', percentage >= 80 ? 'bg-emerald-500' : percentage >= 40 ? 'bg-amber-500' : 'bg-rose-500')}
                style={{ width: `${percentage}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-slate-600">{percentage}% complete</p>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-slate-600">
            <li className="flex items-center justify-between">
              <span>CV uploaded</span>
              <span className={cx('font-medium', documentCount > 0 ? 'text-emerald-600' : 'text-slate-400')}>
                {documentCount > 0 ? 'Yes' : 'No'}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span>Headline and summary</span>
              <span className={cx('font-medium', percentage === 100 ? 'text-emerald-600' : 'text-slate-400')}>
                {percentage === 100 ? 'Complete' : 'In progress'}
              </span>
            </li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/profile" className="btn-secondary">Edit profile</Link>
            <Link to="/documents" className="btn-secondary">Manage documents</Link>
          </div>
        </section>
      </div>
    </div>
  );
}