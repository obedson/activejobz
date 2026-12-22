import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import MatchRing from '../../components/MatchRing';
import Spinner from '../../components/Spinner';
import { ApiError, api, downloadApiFile, formatApiError } from '../../lib/api';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '../../lib/analytics';
import { useAuth } from '../../lib/auth';
import { usePageTitle } from '../../lib/useTitle';
import type { Application, DocumentItem, Job } from '../../lib/types';
import { EMPLOYMENT_LABELS, WORK_MODE_LABELS, formatDate, formatMoney } from '../../lib/utils';

interface JobResponse {
  job: Job;
}

interface DocumentsResponse {
  documents: DocumentItem[];
}

interface ApplicationsResponse {
  applications: Application[];
}

interface SavedResponse {
  jobs: Array<{ id: number }>;
}

interface AnalyzeResponse {
  jobId: number;
  match: {
    score: number;
    reasons: {
      skillMatches: string[];
      experienceMatches: string[];
      locationMatch: boolean;
      titleSimilarity: number;
      keywords: string[];
    };
  };
  analysis: string;
}

interface GenerateResponse {
  document: { id: number; fileName: string };
  body?: string;
}

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const jobId = Number(id);
  const validId = Number.isInteger(jobId) && jobId > 0;
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(validId);
  const [notFound, setNotFound] = useState(!validId);
  const [error, setError] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [applied, setApplied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [metaWarning, setMetaWarning] = useState<string | null>(null);

  const [coverLetter, setCoverLetter] = useState('');
  const [documentId, setDocumentId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const [analysisResult, setAnalysisResult] = useState<AnalyzeResponse | null>(null);
  const viewedJobId = useRef<number | null>(null);
  const startedApplicationJobId = useRef<number | null>(null);
  const [aiStatus, setAiStatus] = useState<{ text: string; generatedDoc?: { id: number; fileName: string } } | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  usePageTitle(job?.title ?? 'Job details');

  const loadJob = useCallback(async (signal?: AbortSignal) => {
    if (!validId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const data = await api<JobResponse>(`/jobs/${jobId}`, { signal });
      setJob(data.job);
      if (viewedJobId.current !== jobId) {
        viewedJobId.current = jobId;
        trackAnalyticsEvent(ANALYTICS_EVENTS.JOB_VIEWED, { job_id: jobId, title: data.job.title });
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(formatApiError(err, 'Failed to load job'));
    } finally {
      setLoading(false);
    }
  }, [jobId, validId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadJob(controller.signal);
    return () => controller.abort();
  }, [loadJob]);

  useEffect(() => {
    if (!validId || user?.role !== 'job_seeker') return;
    let cancelled = false;
    async function loadSeekerData(): Promise<void> {
      try {
        const [documentData, applicationData, savedData] = await Promise.all([
          api<DocumentsResponse>('/documents'),
          api<ApplicationsResponse>('/applications?limit=100'),
          api<SavedResponse>('/saved-jobs'),
        ]);
        if (cancelled) return;
        setDocuments(documentData.documents);
        setApplied(applicationData.applications.some((application) => application.job_id === jobId));
        setSaved(savedData.jobs.some((item) => item.id === jobId));
      } catch {
        if (!cancelled) setMetaWarning('Could not load your saved CVs or application history.');
      }
    }
    void loadSeekerData();
    return () => {
      cancelled = true;
    };
  }, [user, jobId, validId]);

  if (loading) return <Spinner full />;
  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState title="Job not found" message="This job may have been closed, expired, or removed." />
        <div className="mt-4 text-center">
          <Link to="/jobs" className="btn-secondary">Back to jobs</Link>
        </div>
      </div>
    );
  }
  if (error || !job) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState message={error ?? 'Failed to load job'} onRetry={() => void loadJob()} />
      </div>
    );
  }

  const isSeeker = user?.role === 'job_seeker';
  const primaryCv =
    documents.find((document) => document.kind === 'cv' && Boolean(document.is_primary_cv)) ??
    documents.find((document) => document.kind === 'cv');

  const requireLogin = () => {
    navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
  };

  const toggleSaved = async () => {
    if (!isSeeker) {
      requireLogin();
      return;
    }
    setSaveError(null);
    try {
      const result = await api<{ saved: boolean }>(`/saved-jobs/${job.id}/toggle`, { method: 'POST' });
      setSaved(result.saved);
      if (result.saved) {
        trackAnalyticsEvent(ANALYTICS_EVENTS.JOB_SAVED, { job_id: job.id });
      }
    } catch (err) {
      setSaveError(formatApiError(err, 'Could not update saved job'));
    }
  };

  const markApplicationStarted = () => {
    if (startedApplicationJobId.current === job.id) return;
    startedApplicationJobId.current = job.id;
    trackAnalyticsEvent(ANALYTICS_EVENTS.APPLICATION_STARTED, { job_id: job.id });
  };

  const runAi = async (kind: 'analyze' | 'tailor-cv' | 'cover-letter') => {
    setAiBusy(kind);
    setAiError(null);
    try {
      if (kind === 'analyze') {
        const data = await api<AnalyzeResponse>(`/ai/jobs/${job.id}/analyze`, { method: 'POST' });
        setAnalysisResult(data);
      } else if (kind === 'tailor-cv') {
        const data = await api<GenerateResponse>(`/ai/jobs/${job.id}/tailor-cv`, { method: 'POST' });
        const documentData = await api<DocumentsResponse>('/documents');
        setDocuments(documentData.documents);
        setDocumentId(String(data.document.id));
        setAiStatus({
          text: `Tailored CV "${data.document.fileName}" generated and selected for this application.`,
          generatedDoc: data.document,
        });
      } else {
        const data = await api<GenerateResponse>(`/ai/jobs/${job.id}/cover-letter`, {
          method: 'POST',
          body: { notes: coverLetter || undefined },
        });
        if (data.body) setCoverLetter(data.body);
        setAiStatus({
          text: 'Cover letter draft is ready below. Review and personalize it before applying.',
          generatedDoc: data.document,
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        requireLogin();
        return;
      }
      setAiError(formatApiError(err, 'AI request failed'));
    } finally {
      setAiBusy(null);
    }
  };

  const submitApplication = async (event: FormEvent) => {
    event.preventDefault();
    if (!isSeeker) {
      requireLogin();
      return;
    }
    setSubmitting(true);
    setApplyError(null);
    try {
      const data = await api<{ application: Application }>(`/jobs/${job.id}/apply`, {
        method: 'POST',
        body: {
          coverLetter: coverLetter || null,
          documentId: documentId ? Number(documentId) : null,
        },
      });
      trackAnalyticsEvent(ANALYTICS_EVENTS.APPLICATION_SUBMITTED, {
        job_id: job.id,
        application_id: data.application.id,
      });
      navigate(`/applications/${data.application.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        requireLogin();
        return;
      }
      setApplyError(formatApiError(err, 'Could not submit application'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        Back to jobs
      </Link>

      {saveError && <Alert variant="error">{saveError}</Alert>}
      {metaWarning && <Alert variant="info">{metaWarning}</Alert>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <div className="card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="break-words font-display text-2xl font-bold text-on-surface sm:text-[28px]">{job.title}</h1>
                {job.company && (
                  <Link
                    to={`/companies/${job.company.slug}`}
                    className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant"
                  >
                    {job.company.name}
                    <Icon name="open_in_new" className="text-[15px]" />
                  </Link>
                )}
              </div>
              <button
                type="button"
                onClick={() => void toggleSaved()}
                className="btn-secondary"
              >
                <Icon name="bookmark" className="text-[18px]" filled={saved} />
                {saved ? 'Saved' : 'Save job'}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {job.location && (
                <span className="badge bg-surface-container-low text-on-surface-variant">
                  <Icon name="location_on" className="text-[14px]" />
                  {job.city ? `${job.city}, ` : ''}{job.location}
                </span>
              )}
              {job.employment_type && (
                <span className="badge bg-surface-container-low text-on-surface-variant">
                  {EMPLOYMENT_LABELS[job.employment_type]}
                </span>
              )}
              {job.work_mode && (
                <span className="badge bg-primary-fixed/70 text-on-primary-fixed-variant">
                  {WORK_MODE_LABELS[job.work_mode]}
                </span>
              )}
              <span className="badge bg-tertiary-fixed/40 text-on-tertiary-fixed-variant tabular-nums">
                {formatMoney(job.salary_min, job.salary_max, job.salary_currency)}
              </span>
              {job.published_at && (
                <span className="badge bg-surface-container-low text-on-surface-variant">
                  Posted {formatDate(job.published_at)}
                </span>
              )}
            </div>

            <div className="mt-6 space-y-6 border-t border-outline-variant/60 pt-6">
              <section>
                <h2 className="font-display text-base font-semibold text-on-surface">About the role</h2>
                <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-on-surface-variant">{job.description}</p>
              </section>
              {job.requirements && (
                <section>
                  <h2 className="font-display text-base font-semibold text-on-surface">Requirements</h2>
                  <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-on-surface-variant">{job.requirements}</p>
                </section>
              )}
              {job.responsibilities && (
                <section>
                  <h2 className="font-display text-base font-semibold text-on-surface">Responsibilities</h2>
                  <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-on-surface-variant">{job.responsibilities}</p>
                </section>
              )}
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          {applied ? (
            <div className="card p-6">
              <Alert variant="success">You have already applied to this role.</Alert>
              <Link to="/applications" className="btn-secondary mt-4 w-full text-center">View my applications</Link>
            </div>
          ) : isSeeker ? (
            <form onSubmit={submitApplication} onFocusCapture={markApplicationStarted} className="card p-6">
              <h2 className="font-display text-base font-semibold text-on-surface">Apply for this role</h2>

              {applyError && <div className="mt-3"><Alert variant="error">{applyError}</Alert></div>}

              <div className="mt-4">
                <label className="label" htmlFor="document">CV document</label>
                <select
                  id="document"
                  className="input"
                  value={documentId}
                  onChange={(event) => setDocumentId(event.target.value)}
                >
                  <option value="">{primaryCv ? `Use primary CV (${primaryCv.file_name})` : 'No document selected'}</option>
                  {documents
                    .filter((document) => document.kind === 'cv')
                    .map((document) => (
                      <option key={document.id} value={document.id}>
                        {document.file_name}{document.is_primary_cv ? ' (primary)' : ''}
                      </option>
                    ))}
                </select>
                {documents.length === 0 && (
                  <p className="mt-1.5 text-xs text-on-surface-variant">
                    Upload a CV in <Link to="/documents" className="font-semibold text-primary">Documents</Link> before applying.
                  </p>
                )}
              </div>

              <div className="mt-4">
                <label className="label" htmlFor="coverLetter">Cover letter</label>
                <textarea
                  id="coverLetter"
                  className="input min-h-32"
                  placeholder="Introduce yourself and explain why you are a good fit"
                  value={coverLetter}
                  onChange={(event) => setCoverLetter(event.target.value)}
                />
              </div>

              <div className="mt-4 rounded-xl border border-primary-fixed bg-surface-container-low/70 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <Icon name="auto_awesome" className="text-[16px]" />
                  AI Career Assistants
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-secondary px-3 py-1.5 text-xs"
                    disabled={aiBusy !== null}
                    onClick={() => void runAi('analyze')}
                  >
                    {aiBusy === 'analyze' ? 'Analyzing...' : 'Analyze fit'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary px-3 py-1.5 text-xs"
                    disabled={aiBusy !== null}
                    onClick={() => void runAi('tailor-cv')}
                  >
                    {aiBusy === 'tailor-cv' ? 'Generating...' : 'Tailor CV'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary px-3 py-1.5 text-xs"
                    disabled={aiBusy !== null}
                    onClick={() => void runAi('cover-letter')}
                  >
                    {aiBusy === 'cover-letter' ? 'Writing...' : 'Write cover letter'}
                  </button>
                </div>
              </div>

              {aiError && <div className="mt-3"><Alert variant="error">{aiError}</Alert></div>}

              {aiStatus && (
                <div className="mt-3 space-y-2">
                  <Alert variant="success">{aiStatus.text}</Alert>
                  {aiStatus.generatedDoc && (
                    <button
                      type="button"
                      className="btn-secondary w-full text-xs"
                      onClick={() =>
                        void downloadApiFile(
                          `/documents/${aiStatus.generatedDoc!.id}/download`,
                          aiStatus.generatedDoc!.fileName,
                        ).catch((err) => setAiError(formatApiError(err, 'Download failed')))
                      }
                    >
                      <Icon name="download" className="text-[16px]" />
                      Download {aiStatus.generatedDoc.fileName}
                    </button>
                  )}
                </div>
              )}

              {analysisResult && (
                <div className="mt-3 rounded-xl border border-primary-fixed bg-surface-container-low p-4 text-xs text-on-surface">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-sm font-semibold text-primary">AI Fit Analysis</span>
                    <MatchRing score={analysisResult.match.score} label="" size="sm" />
                  </div>
                  <p className="mt-2 whitespace-pre-line break-words leading-5 text-on-surface-variant">{analysisResult.analysis}</p>
                  {analysisResult.match.reasons.skillMatches.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {analysisResult.match.reasons.skillMatches.map((skill) => (
                        <span key={skill} className="badge bg-tertiary-fixed/40 text-on-tertiary-fixed-variant">
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button type="submit" className="btn-primary mt-5 w-full" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit application'}
              </button>
            </form>
          ) : (
            <div className="card p-6">
              <h2 className="font-display text-base font-semibold text-on-surface">Interested in this role?</h2>
              <p className="mt-1 text-sm text-on-surface-variant">Log in as a job seeker to apply and use AI tools.</p>
              <button type="button" onClick={requireLogin} className="btn-primary mt-4 w-full">Log in to apply</button>
              <Link to="/register?role=job_seeker" className="btn-secondary mt-2 w-full text-center">Create an account</Link>
            </div>
          )}

          <div className="card p-6 text-sm text-on-surface-variant">
            <h2 className="font-display text-base font-semibold text-on-surface">Hiring process</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5">
              <li>Submit your application with a CV and cover letter.</li>
              <li>The employer reviews and updates your status.</li>
              <li>Track every status change under My applications.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
