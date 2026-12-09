import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import MatchRing from '../../components/MatchRing';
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

const TABS: Array<{ key: Tab; label: string; icon: string }> = [
  { key: 'profile', label: 'Profile', icon: 'person' },
  { key: 'documents', label: 'Documents', icon: 'description' },
  { key: 'cover', label: 'Cover letter', icon: 'article' },
  { key: 'match', label: 'Match analysis', icon: 'analytics' },
  { key: 'history', label: 'History', icon: 'history' },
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
        <ErrorState message={error ?? 'Failed to load application'} onRetry={() => void load()} />
      </div>
    );
  }
  if (!application) return <Spinner full />;

  const seeker = application.seeker ?? null;
  const profile = seeker?.profile ?? null;
  const history = [...(application.history ?? [])].reverse();

  const sectionList = (title: string, items: Array<Record<string, unknown>>, render: (item: Record<string, unknown>) => React.ReactNode) => (
    <div className="mt-5">
      <h3 className="font-display text-sm font-semibold text-on-surface">
        {title} <span className="text-on-surface-variant tabular-nums">({items.length})</span>
      </h3>
      {items.length === 0 ? (
        <p className="mt-1.5 text-sm text-on-surface-variant">None listed.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item, index) => (
            <li key={String(item.id ?? index)} className="rounded-xl bg-surface-container-low px-4 py-3 text-sm">
              {render(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <Link
        to={`/employer/jobs/${application.job_id}/applicants`}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant"
      >
        <Icon name="arrow_back" className="text-[18px]" />
        Back to applicants
      </Link>

      <div className="card p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-on-surface">
              {application.seekerName ?? seeker?.name ?? 'Applicant'}
            </h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              {application.jobTitle ?? 'Job'}
              {application.appliedAt && ` · Applied ${formatDate(application.appliedAt)}`}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {application.matchScore != null && <MatchRing score={application.matchScore} />}
            <StatusBadge status={application.status} />
          </div>
        </div>

        <div className="mt-5 border-t border-outline-variant/60 pt-5">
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
          <p className="mt-2 text-xs text-on-surface-variant">
            The candidate sees every status change and note in their application timeline.
          </p>
        </div>

        {notice && <div className="mt-4"><Alert variant="success">{notice}</Alert></div>}
        {error && <div className="mt-4"><Alert variant="error">{error}</Alert></div>}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 border-b border-outline-variant" role="tablist" aria-label="Applicant details">
        {TABS.map((item) => (
          <button
            key={item.key}
            id={`tab-${item.key}`}
            role="tab"
            aria-selected={tab === item.key}
            aria-controls={`panel-${item.key}`}
            type="button"
            className={cx(
              'inline-flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container',
              tab === item.key
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface',
            )}
            onClick={() => setTab(item.key)}
          >
            <Icon name={item.icon} className="text-[18px]" />
            {item.label}
          </button>
        ))}
      </div>

      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="card animate-fade-in p-6">
        {tab === 'profile' && (
          <div>
            <h2 className="font-display text-base font-semibold text-on-surface">Candidate profile</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Email</p>
                <p className="mt-1 break-all font-medium text-on-surface">{seeker?.email ?? 'Not available'}</p>
              </div>
              <div className="min-w-0 rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Headline</p>
                <p className="mt-1 break-words font-medium text-on-surface">{text(profile?.headline) || 'Not set'}</p>
              </div>
              <div className="min-w-0 rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Location</p>
                <p className="mt-1 break-words font-medium text-on-surface">
                  {[text(profile?.city), text(profile?.location)].filter(Boolean).join(', ') || 'Not set'}
                </p>
              </div>
              <div className="min-w-0 rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Experience</p>
                <p className="mt-1 break-words font-medium text-on-surface">
                  {profile?.years_experience != null ? `${text(profile.years_experience)} years` : 'Not set'}
                  {text(profile?.current_title) ? ` · ${text(profile?.current_title)}` : ''}
                </p>
              </div>
            </div>
            {text(profile?.summary) && (
              <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-surface-container-low px-4 py-3 text-sm leading-6 text-on-surface">
                {text(profile?.summary)}
              </p>
            )}

            {sectionList('Education', seeker?.education ?? [], (item) => (
              <div>
                <p className="font-semibold text-on-surface">{text(item.institution)}</p>
                <p className="text-on-surface-variant">{[text(item.degree), text(item.field_of_study)].filter(Boolean).join(' · ')}</p>
                <p className="text-xs text-on-surface-variant">{[text(item.start_date), text(item.end_date)].filter(Boolean).join(' – ')}</p>
              </div>
            ))}
            {sectionList('Work experience', seeker?.experience ?? [], (item) => (
              <div>
                <p className="font-semibold text-on-surface">{text(item.title)}</p>
                <p className="text-on-surface-variant">{[text(item.company), text(item.location)].filter(Boolean).join(' · ')}</p>
                <p className="text-xs text-on-surface-variant">{[text(item.start_date), text(item.end_date)].filter(Boolean).join(' – ')}</p>
              </div>
            ))}
            {sectionList('Skills', seeker?.skills ?? [], (item) => (
              <p className="text-on-surface">
                {text(item.name)}
                {text(item.level) && <span className="badge ml-2 bg-primary-fixed text-on-primary-fixed-variant">{text(item.level)}</span>}
              </p>
            ))}
            {sectionList('Certifications', seeker?.certifications ?? [], (item) => {
              const verified = text(item.verification_status) === 'verified';
              const source = text(item.credential_source);
              const dates = [text(item.issue_date), text(item.expiration_date)].filter(Boolean).join(' – ');
              return (
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-on-surface">{text(item.name)}</p>
                    {verified && (
                      <span className="badge bg-primary-fixed text-on-primary-fixed-variant">
                        <Icon name="verified" className="text-[14px]" />Verified
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {text(item.issuing_organization)}
                    {source ? ` · ${source}` : ''}
                  </p>
                  {dates && <p className="text-xs text-on-surface-variant">{dates}</p>}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'documents' && (
          <div>
            <h2 className="font-display text-base font-semibold text-on-surface">Attached application document</h2>
            {(seeker?.documents ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-on-surface-variant">The candidate did not attach a CV document to this application.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {(seeker?.documents ?? []).map((document) => (
                  <li key={String(document.id)} className="flex flex-col gap-3 rounded-xl border border-outline-variant/80 bg-surface-container-low/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-on-surface">{text(document.file_name)}</p>
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        <span className="badge bg-surface-container text-on-surface-variant">{text(document.kind)}</span>
                        {Number(document.is_primary_cv) === 1 && (
                          <span className="badge ml-2 bg-tertiary-fixed/50 text-on-tertiary-fixed-variant">Primary CV</span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Download ${text(document.file_name)}`}
                      className="btn-secondary shrink-0 self-start px-3 py-1.5 text-xs sm:self-auto"
                      onClick={() => void download(document)}
                    >
                      <Icon name="download" className="text-[16px]" />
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
            <h2 className="font-display text-base font-semibold text-on-surface">Cover letter</h2>
            {text(application.coverLetter) ? (
              <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-surface-container-low px-4 py-4 text-sm leading-6 text-on-surface">
                {text(application.coverLetter)}
              </p>
            ) : (
              <p className="mt-3 text-sm text-on-surface-variant">The candidate did not include a cover letter.</p>
            )}
          </div>
        )}

        {tab === 'match' && (
          <div>
            <h2 className="font-display text-base font-semibold text-on-surface">Match analysis</h2>
            <div className="mt-4 flex items-center gap-4">
              <MatchRing score={application.matchScore ?? 0} />
              <div className="flex-1 max-w-md">
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
                  <div
                    className={cx(
                      'h-full rounded-full transition-all duration-300',
                      (application.matchScore ?? 0) >= 0.6
                        ? 'bg-tertiary'
                        : (application.matchScore ?? 0) >= 0.35
                        ? 'bg-primary-container'
                        : 'bg-error',
                    )}
                    style={{ width: `${Math.round((application.matchScore ?? 0) * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-sm text-on-surface-variant tabular-nums">
                  Overall score: <span className="font-semibold text-on-surface">{Math.round((application.matchScore ?? 0) * 100)}%</span>
                </p>
              </div>
            </div>
            {application.matchReasons && (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Matching skills</p>
                  <p className="mt-1 font-medium text-on-surface">
                    {application.matchReasons.skillMatches.length > 0
                      ? application.matchReasons.skillMatches.join(', ')
                      : 'None'}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Experience</p>
                  <p className="mt-1 font-medium text-on-surface">
                    {application.matchReasons.experienceMatches.length > 0
                      ? application.matchReasons.experienceMatches.join(', ')
                      : 'Not a strong match'}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Location</p>
                  <p className="mt-1 font-medium text-on-surface">
                    {application.matchReasons.locationMatch ? 'Matches the job location' : 'Different location'}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Keyword overlap</p>
                  <p className="mt-1 font-medium text-on-surface">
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
            <h2 className="font-display text-base font-semibold text-on-surface">Status history</h2>
            {history.length === 0 ? (
              <p className="mt-3 text-sm text-on-surface-variant">No status updates recorded.</p>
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
          </div>
        )}
      </div>
    </div>
  );
}
