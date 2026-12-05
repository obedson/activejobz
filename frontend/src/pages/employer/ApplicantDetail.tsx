import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ErrorState from '../../components/ErrorState';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import { ApiError, api, downloadApiFile, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { Application, ApplicationStatus } from '../../lib/types';
import { cx, formatDate } from '../../lib/utils';

interface ApplicationResponse {
  application: Application;
}

type Tab = 'profile' | 'documents' | 'cover' | 'match' | 'history';

const STATUS_FLOW: ApplicationStatus[] = ['submitted', 'under_review', 'shortlisted', 'rejected', 'hired'];

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'profile', label: 'Profile' },
  { key: 'documents', label: 'Documents' },
  { key: 'cover', label: 'Cover letter' },
  { key: 'match', label: 'Match analysis' },
  { key: 'history', label: 'History' },
];

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

export default function EmployerApplicantDetail() {
  const { id } = useParams<{ id: string }>();
  const applicationId = Number(id);
  const validId = Number.isInteger(applicationId) && applicationId > 0;

  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(validId);
  const [notFound, setNotFound] = useState(!validId);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('profile');
  const [status, setStatus] = useState<ApplicationStatus>('submitted');
  const [note, setNote] = useState('');
  const [updating, setUpdating] = useState(false);

  usePageTitle(application?.seekerName ? `Review · ${application.seekerName}` : 'Applicant review');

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
      const data = await api<ApplicationResponse>(`/employer/applications/${applicationId}`);
      setApplication(data.application);
      setStatus(data.application.status);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(formatApiError(err, 'Failed to load applicant'));
    } finally {
      setLoading(false);
    }
  }, [applicationId, validId]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateStatus = async () => {
    setUpdating(true);
    setError(null);
    setNotice(null);
    try {
      const data = await api<ApplicationResponse>(`/employer/applications/${applicationId}/status`, {
        method: 'PATCH',
        body: { status, note: note || null },
      });
      setApplication(data.application);
      setStatus(data.application.status);
      setNotice('Status updated.');
      setNote('');
    } catch (err) {
      setError(formatApiError(err, 'Could not update status'));
    } finally {
      setUpdating(false);
    }
  };

  const download = async (doc: Record<string, unknown>) => {
    setError(null);
    try {
      await downloadApiFile(`/documents/${doc.id}/download`, text(doc.file_name) || 'cv.pdf');
    } catch (err) {
      setError(formatApiError(err, 'Could not download the document'));
    }
  };

  if (loading) return <Spinner full />;
  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState title="Application not found" message="This application does not exist or belongs to another employer." />
        <div className="mt-4 text-center">
          <Link to="/employer/jobs" className="btn-secondary">Back to jobs</Link>
        </div>
      </div>
    );
  }
  if (error && !application) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }
  if (!application) return <Spinner full />;

  const seeker = application.seeker ?? null;
  const profile = seeker?.profile ?? null;
  const history = [...(application.history ?? [])].reverse();

  const sectionList = (title: string, items: Array<Record<string, unknown>>, render: (item: Record<string, unknown>) => React.ReactNode) => (
    <div className="mt-4">
      <h3 className="text-sm font-semibold text-slate-900">{title} ({items.length})</h3>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-slate-600">None listed.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item, index) => (
            <li key={String(item.id ?? index)} className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              {render(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to={`/employer/jobs/${application.job_id}/applicants`} className="text-sm font-medium text-brand-600 hover:text-brand-700">
        Back to applicants
      </Link>

      <div className="card mt-4 px-6 py-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {application.seekerName ?? seeker?.name ?? 'Applicant'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {application.jobTitle ?? 'Job'}
              {application.appliedAt && ` · Applied ${formatDate(application.appliedAt)}`}
            </p>
            {application.matchScore != null && (
              <p className="mt-1 text-sm text-slate-600">
                Match score: <span className="font-semibold text-slate-900">{Math.round(application.matchScore * 100)}%</span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={application.status} />
          </div>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="sm:w-56">
              <label className="label" htmlFor="status">Move to status</label>
              <select
                id="status"
                className="input"
                value={status}
                onChange={(event) => setStatus(event.target.value as ApplicationStatus)}
              >
                {STATUS_FLOW.map((value) => (
                  <option key={value} value={value}>
                    {value.replace('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase())}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="label" htmlFor="note">Note (optional)</label>
              <input
                id="note"
                className="input"
                placeholder="Add context for this status change"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
            <button type="button" className="btn-primary" disabled={updating} onClick={() => void updateStatus()}>
              {updating ? 'Updating...' : 'Update status'}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-600">
            The candidate sees every status change and note in their application timeline.
          </p>
        </div>

        {notice && <div className="mt-4"><Alert variant="success">{notice}</Alert></div>}
        {error && <div className="mt-4"><Alert variant="error">{error}</Alert></div>}
      </div>

      <div className="mt-6 flex flex-wrap gap-1 border-b border-slate-200" role="tablist" aria-label="Applicant details">
        {TABS.map((item) => (
          <button
            key={item.key}
            id={`tab-${item.key}`}
            role="tab"
            aria-selected={tab === item.key}
            aria-controls={`panel-${item.key}`}
            type="button"
            className={cx(
              'rounded-t-lg px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
              tab === item.key
                ? 'border-b-2 border-brand-600 text-brand-700'
                : 'text-slate-600 hover:text-slate-900',
            )}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="card mt-4 px-6 py-6">
        {tab === 'profile' && (
          <div>
            <h2 className="text-base font-semibold text-slate-900">Candidate profile</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                <p className="text-slate-600">Email</p>
                <p className="mt-1 font-medium text-slate-900">{seeker?.email ?? 'Not available'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                <p className="text-slate-600">Headline</p>
                <p className="mt-1 font-medium text-slate-900">{text(profile?.headline) || 'Not set'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                <p className="text-slate-600">Location</p>
                <p className="mt-1 font-medium text-slate-900">
                  {[text(profile?.city), text(profile?.location)].filter(Boolean).join(', ') || 'Not set'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                <p className="text-slate-600">Experience</p>
                <p className="mt-1 font-medium text-slate-900">
                  {profile?.years_experience != null ? `${text(profile.years_experience)} years` : 'Not set'}
                  {text(profile?.current_title) ? ` · ${text(profile?.current_title)}` : ''}
                </p>
              </div>
            </div>
            {text(profile?.summary) && (
              <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
                {text(profile?.summary)}
              </p>
            )}

            {sectionList('Education', seeker?.education ?? [], (item) => (
              <div>
                <p className="font-medium text-slate-900">{text(item.institution)}</p>
                <p className="text-slate-700">{[text(item.degree), text(item.field_of_study)].filter(Boolean).join(' · ')}</p>
                <p className="text-xs text-slate-600">{[text(item.start_date), text(item.end_date)].filter(Boolean).join(' – ')}</p>
              </div>
            ))}
            {sectionList('Work experience', seeker?.experience ?? [], (item) => (
              <div>
                <p className="font-medium text-slate-900">{text(item.title)}</p>
                <p className="text-slate-700">{[text(item.company), text(item.location)].filter(Boolean).join(' · ')}</p>
                <p className="text-xs text-slate-600">{[text(item.start_date), text(item.end_date)].filter(Boolean).join(' – ')}</p>
              </div>
            ))}
            {sectionList('Skills', seeker?.skills ?? [], (item) => (
              <p className="text-slate-700">
                {text(item.name)}
                {text(item.level) && <span className="ml-2 badge bg-slate-100 text-slate-700">{text(item.level)}</span>}
              </p>
            ))}
            {sectionList('Certifications', seeker?.certifications ?? [], (item) => (
              <div>
                <p className="font-medium text-slate-900">{text(item.name)}</p>
                <p className="text-xs text-slate-600">{text(item.issuing_organization)}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'documents' && (
          <div>
            <h2 className="text-base font-semibold text-slate-900">Attached application document</h2>
            {(seeker?.documents ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">The candidate did not attach a CV document to this application.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {(seeker?.documents ?? []).map((document) => (
                  <li key={String(document.id)} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{text(document.file_name)}</p>
                      <p className="text-xs text-slate-600">
                        <span className="badge bg-slate-100 text-slate-700">{text(document.kind)}</span>
                        {Number(document.is_primary_cv) === 1 && (
                          <span className="badge ml-2 bg-emerald-100 text-emerald-700">Primary CV</span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Download ${text(document.file_name)}`}
                      className="btn-secondary px-3 py-1.5 text-xs"
                      onClick={() => void download(document)}
                    >
                      Download
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'cover' && (
          <div>
            <h2 className="text-base font-semibold text-slate-900">Cover letter</h2>
            {text(application.coverLetter) ? (
              <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
                {text(application.coverLetter)}
              </p>
            ) : (
              <p className="mt-3 text-sm text-slate-600">The candidate did not include a cover letter.</p>
            )}
          </div>
        )}

        {tab === 'match' && (
          <div>
            <h2 className="text-base font-semibold text-slate-900">Match analysis</h2>
            <div className="mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-100">
              <div
                className={cx('h-full rounded-full', (application.matchScore ?? 0) >= 0.6 ? 'bg-emerald-600' : (application.matchScore ?? 0) >= 0.35 ? 'bg-amber-500' : 'bg-rose-500')}
                style={{ width: `${Math.round((application.matchScore ?? 0) * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-slate-700">
              Score {Math.round((application.matchScore ?? 0) * 100)}%
            </p>
            {application.matchReasons && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                  <p className="text-slate-600">Matching skills</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {application.matchReasons.skillMatches.length > 0
                      ? application.matchReasons.skillMatches.join(', ')
                      : 'None'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                  <p className="text-slate-600">Experience</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {application.matchReasons.experienceMatches.length > 0
                      ? application.matchReasons.experienceMatches.join(', ')
                      : 'Not a strong match'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                  <p className="text-slate-600">Location</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {application.matchReasons.locationMatch ? 'Matches the job location' : 'Different location'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                  <p className="text-slate-600">Keyword overlap</p>
                  <p className="mt-1 font-medium text-slate-900">
                    {application.matchReasons.keywords.length > 0
                      ? application.matchReasons.keywords.join(', ')
                      : 'None'}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div>
            <h2 className="text-base font-semibold text-slate-900">Status history</h2>
            {history.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">No status updates recorded.</p>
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
          </div>
        )}
      </div>
    </div>
  );
}
