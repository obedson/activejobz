import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ErrorState from '../../components/ErrorState';
import Spinner from '../../components/Spinner';
import { ApiError, api, downloadApiFile, formatApiError } from '../../lib/api';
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
    } catch (err) {
      setSaveError(formatApiError(err, 'Could not update saved job'));
    }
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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">
        Back to jobs
      </Link>

      {saveError && <div className="mt-4"><Alert variant="error">{saveError}</Alert></div>}
      {metaWarning && <div className="mt-4"><Alert variant="info">{metaWarning}</Alert></div>}

      <div className="mt-4 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="card px-6 py-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">{job.title}</h1>
                {job.company && (
                  <Link
                    to={`/companies/${job.company.slug}`}
                    className="mt-1 block text-sm font-medium text-brand-600 hover:text-brand-700"
                  >
                    {job.company.name}
                  </Link>
                )}
              </div>
              <button
                type="button"
                onClick={toggleSaved}
                className="btn-secondary"
              >
                {saved ? 'Saved' : 'Save job'}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {job.location && <span>{job.city ? `${job.city}, ` : ''}{job.location}</span>}
              {job.employment_type && <span>{EMPLOYMENT_LABELS[job.employment_type]}</span>}
              {job.work_mode && <span>{WORK_MODE_LABELS[job.work_mode]}</span>}
              <span>{formatMoney(job.salary_min, job.salary_max, job.salary_currency)}</span>
              {job.published_at && <span>Posted {formatDate(job.published_at)}</span>}
            </div>

            <div className="mt-6 space-y-6">
              <section>
                <h2 className="text-base font-semibold text-slate-900">About the role</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{job.description}</p>
              </section>
              {job.requirements && (
                <section>
                  <h2 className="text-base font-semibold text-slate-900">Requirements</h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{job.requirements}</p>
                </section>
              )}
              {job.responsibilities && (
                <section>
                  <h2 className="text-base font-semibold text-slate-900">Responsibilities</h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{job.responsibilities}</p>
                </section>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {applied ? (
            <div className="card px-5 py-5">
              <Alert variant="success">You have already applied to this role.</Alert>
              <Link to="/applications" className="btn-secondary mt-4 block text-center">View my applications</Link>
            </div>
          ) : isSeeker ? (
            <form onSubmit={submitApplication} className="card px-5 py-5">
              <h2 className="text-base font-semibold text-slate-900">Apply for this role</h2>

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
                  <p className="mt-1 text-xs text-slate-600">
                    Upload a CV in <Link to="/documents" className="font-medium text-brand-600">Documents</Link> before applying.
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

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  disabled={aiBusy !== null}
                  onClick={() => runAi('analyze')}
                >
                  {aiBusy === 'analyze' ? 'Analyzing...' : 'Analyze fit'}
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  disabled={aiBusy !== null}
                  onClick={() => runAi('tailor-cv')}
                >
                  {aiBusy === 'tailor-cv' ? 'Generating...' : 'Tailor CV'}
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  disabled={aiBusy !== null}
                  onClick={() => runAi('cover-letter')}
                >
                  {aiBusy === 'cover-letter' ? 'Writing...' : 'Write cover letter'}
                </button>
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
                      Download {aiStatus.generatedDoc.fileName}
                    </button>
                  )}
                </div>
              )}

              {analysisResult && (
                <div className="mt-3 rounded-lg border border-brand-200 bg-brand-50/70 p-3 text-xs text-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-brand-700">AI Fit Analysis</span>
                    <span className="badge bg-brand-600 text-white">
                      {Math.round(analysisResult.match.score * 100)}% match
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line leading-5 text-slate-700">{analysisResult.analysis}</p>
                  {analysisResult.match.reasons.skillMatches.length > 0 && (
                    <p className="mt-2 text-slate-600">
                      <span className="font-medium text-slate-800">Matched skills:</span>{' '}
                      {analysisResult.match.reasons.skillMatches.join(', ')}
                    </p>
                  )}
                </div>
              )}

              <button type="submit" className="btn-primary mt-5 w-full" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit application'}
              </button>
            </form>
          ) : (
            <div className="card px-5 py-5">
              <h2 className="text-base font-semibold text-slate-900">Interested in this role?</h2>
              <p className="mt-1 text-sm text-slate-600">Log in as a job seeker to apply.</p>
              <button type="button" onClick={requireLogin} className="btn-primary mt-4 w-full">Log in to apply</button>
              <Link to="/register?role=job_seeker" className="btn-secondary mt-2 block text-center">Create an account</Link>
            </div>
          )}

          <div className="card px-5 py-5 text-sm text-slate-600">
            <h2 className="text-base font-semibold text-slate-900">Hiring process</h2>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-slate-600">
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
