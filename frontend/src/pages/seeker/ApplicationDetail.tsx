import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import MatchRing from '../../components/MatchRing';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import { ApiError, api, formatApiError } from '../../lib/api';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '../../lib/analytics';
import { usePageTitle } from '../../lib/useTitle';
import type { Application } from '../../lib/types';
import { formatDate } from '../../lib/utils';

interface ApplicationResponse {
  application: Application;
}

export default function SeekerApplicationDetail() {
  const { id } = useParams<{ id: string }>();
  const applicationId = Number(id);
  const validId = Number.isInteger(applicationId) && applicationId > 0;
  const navigate = useNavigate();

  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(validId);
  const [notFound, setNotFound] = useState(!validId);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const completedTracked = useRef(false);

  usePageTitle(application?.jobTitle ?? 'Application details');

  const load = useCallback(async () => {
    if (!validId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const data = await api<ApplicationResponse>(`/applications/${applicationId}`);
      setApplication(data.application);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(formatApiError(err, 'Failed to load application'));
    } finally {
      setLoading(false);
    }
  }, [applicationId, validId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (application?.status !== 'hired' || completedTracked.current) return;
    completedTracked.current = true;
    trackAnalyticsEvent(ANALYTICS_EVENTS.APPLICATION_COMPLETED, {
      application_id: applicationId,
      job_id: application.job_id,
      status: 'hired',
    });
  }, [application?.status, application?.job_id, applicationId]);

  const confirmWithdraw = async () => {
    if (!application) return;
    setWithdrawing(true);
    setActionError(null);
    try {
      await api(`/applications/${application.id}/withdraw`, { method: 'POST' });
      setConfirmOpen(false);
      navigate('/applications', { replace: true });
    } catch (err) {
      setActionError(formatApiError(err, 'Could not withdraw application'));
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading) return <Spinner full />;
  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState title="Application not found" message="This application does not exist or was removed." />
        <div className="mt-4 text-center">
          <Link to="/applications" className="btn-secondary">Back to applications</Link>
        </div>
      </div>
    );
  }
  if (error || !application) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState message={error ?? 'Failed to load application'} onRetry={() => void load()} />
      </div>
    );
  }

  const history = [...(application.history ?? [])].reverse();

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/applications" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        Back to applications
      </Link>

      <div className="card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="break-words font-display text-2xl font-bold text-on-surface">
              {application.jobTitle ?? application.job?.title ?? 'Application'}
            </h1>
            <Link
              to={application.companySlug ? `/companies/${application.companySlug}` : '/jobs'}
              className="mt-1 inline-block text-sm font-semibold text-primary hover:text-on-primary-fixed-variant"
            >
              {application.companyName ?? application.job?.company?.name ?? 'Company'}
            </Link>
            <p className="mt-2 text-sm text-on-surface-variant">
              Applied {formatDate(application.appliedAt)}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {application.matchScore != null && <MatchRing score={application.matchScore} />}
            <div className="flex flex-col items-start gap-2.5 sm:items-end">
              <StatusBadge status={application.status} />
              {application.status !== 'hired' && (
                <button type="button" className="btn-danger px-3.5 py-1.5 text-xs" disabled={withdrawing} onClick={() => setConfirmOpen(true)}>
                  {withdrawing ? 'Withdrawing...' : 'Withdraw application'}
                </button>
              )}
            </div>
          </div>
        </div>

        {actionError && <div className="mt-4"><Alert variant="error">{actionError}</Alert></div>}

        {application.matchReasons && (
          <div className="mt-6 border-t border-outline-variant/60 pt-5">
            <h2 className="font-display text-base font-semibold text-on-surface">Match analysis</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Matching skills</p>
                <p className="mt-1 font-medium text-on-surface">
                  {application.matchReasons.skillMatches.length > 0
                    ? application.matchReasons.skillMatches.join(', ')
                    : 'None listed'}
                </p>
              </div>
              <div className="rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Location</p>
                <p className="mt-1 font-medium text-on-surface">
                  {application.matchReasons.locationMatch ? 'Matches the job location' : 'Different location'}
                </p>
              </div>
            </div>
          </div>
        )}

        {application.coverLetter && (
          <div className="mt-6 border-t border-outline-variant/60 pt-5">
            <h2 className="font-display text-base font-semibold text-on-surface">Your cover letter</h2>
            <p className="mt-2 whitespace-pre-line break-words rounded-xl bg-surface-container-low px-4 py-3 text-sm leading-6 text-on-surface">
              {application.coverLetter}
            </p>
          </div>
        )}
      </div>

      <section className="card p-6">
        <h2 className="font-display text-base font-semibold text-on-surface">Status history</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-on-surface-variant">No status updates yet.</p>
        ) : (
          <ol className="mt-4 space-y-4 border-l-2 border-primary-fixed pl-4">
            {history.map((entry) => (
              <li key={entry.id} className="relative">
                <span aria-hidden="true" className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary-container ring-4 ring-surface-container-lowest" />
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={entry.status} />
                  <span className="text-xs text-on-surface-variant">{formatDate(entry.created_at)}</span>
                </div>
                {entry.note && <p className="mt-1.5 text-sm text-on-surface">{entry.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <ConfirmModal
        open={confirmOpen}
        title="Withdraw application"
        message="Withdraw this application? This action cannot be undone."
        confirmLabel="Withdraw"
        busy={withdrawing}
        onConfirm={() => void confirmWithdraw()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
