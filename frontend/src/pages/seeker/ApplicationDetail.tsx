import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import ErrorState from '../../components/ErrorState';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import { ApiError, api, formatApiError } from '../../lib/api';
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
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/applications" className="text-sm font-medium text-brand-600 hover:text-brand-700">
        Back to applications
      </Link>

      <div className="card mt-4 px-6 py-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {application.jobTitle ?? application.job?.title ?? 'Application'}
            </h1>
            <Link
              to={application.companySlug ? `/companies/${application.companySlug}` : '/jobs'}
              className="mt-1 block text-sm font-medium text-brand-600 hover:text-brand-700"
            >
              {application.companyName ?? application.job?.company?.name ?? 'Company'}
            </Link>
            <p className="mt-2 text-sm text-slate-600">
              Applied {formatDate(application.appliedAt)}
              {application.matchScore != null && ` · Match ${Math.round(application.matchScore * 100)}%`}
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 sm:items-end">
            <StatusBadge status={application.status} />
            {application.status !== 'hired' && (
              <button type="button" className="btn-danger" disabled={withdrawing} onClick={() => setConfirmOpen(true)}>
                {withdrawing ? 'Withdrawing...' : 'Withdraw application'}
              </button>
            )}
          </div>
        </div>

        {actionError && <div className="mt-4"><Alert variant="error">{actionError}</Alert></div>}

        {application.matchReasons && (
          <div className="mt-6">
            <h2 className="text-base font-semibold text-slate-900">Match analysis</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                <p className="text-slate-600">Matching skills</p>
                <p className="mt-1 font-medium text-slate-900">
                  {application.matchReasons.skillMatches.length > 0
                    ? application.matchReasons.skillMatches.join(', ')
                    : 'None listed'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                <p className="text-slate-600">Location</p>
                <p className="mt-1 font-medium text-slate-900">
                  {application.matchReasons.locationMatch ? 'Matches the job location' : 'Different location'}
                </p>
              </div>
            </div>
          </div>
        )}

        {application.coverLetter && (
          <div className="mt-6">
            <h2 className="text-base font-semibold text-slate-900">Your cover letter</h2>
            <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
              {application.coverLetter}
            </p>
          </div>
        )}
      </div>

      <section className="card mt-6 px-6 py-6">
        <h2 className="text-base font-semibold text-slate-900">Status history</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">No status updates yet.</p>
        ) : (
          <ol className="mt-4 space-y-4">
            {history.map((entry) => (
              <li key={entry.id} className="flex gap-3">
                <span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" />
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    <StatusBadge status={entry.status} />
                    <span className="ml-2 text-xs font-normal text-slate-600">{formatDate(entry.created_at)}</span>
                  </p>
                  {entry.note && <p className="mt-1 text-sm text-slate-700">{entry.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <ConfirmModal
        open={confirmOpen}
        title="Withdraw application"
        message="Withdraw this application? This cannot be undone."
        confirmLabel="Withdraw"
        busy={withdrawing}
        onConfirm={() => void confirmWithdraw()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
