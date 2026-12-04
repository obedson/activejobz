import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Application, DocumentItem, Job } from '../../lib/types';
import {
  EMPLOYMENT_LABELS,
  WORK_MODE_LABELS,
  formatDate,
  formatMoney,
} from '../../lib/utils';
import Alert from '../../components/Alert';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';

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
  content?: unknown;
}

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const jobId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [applied, setApplied] = useState(false);
  const [saved, setSaved] = useState(false);

  const [coverLetter, setCoverLetter] = useState('');
  const [documentId, setDocumentId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      setLoading(true);
      setNotFound(false);
      setError(null);
      try {
        const data = await api<JobResponse>(`/jobs/${jobId}`);
        if (cancelled) return;
        setJob(data.job);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setError(err instanceof Error ? err.message : 'Failed to load job');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  useEffect(() => {
    if (user?.role !== 'job_seeker') return;
    let cancelled = false;
    async function load(): Promise<void> {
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
        if (!cancelled) setError('Could not load your profile data');
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user, jobId]);

  if (loading) return <Spinner full />;
  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState title="Job not found" message="This job may have been closed or removed." />
        <div className="mt-4 text-center">
          <Link to="/jobs" className="btn-secondary">Back to jobs</Link>
        </div>
      </div>
    );
  }
  if (error || !job) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState message={error ?? 'Failed to load job'} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const isSeeker = user?.role === 'job_seeker';
  const primaryCv = documents.find((document) => document.kind === 'cv');

  const requireLogin = () => {
    navigate('/login', { state: { from: location.pathname } });
  };

  const toggleSaved = async () => {
    if (!isSeeker) {
      requireLogin();
      return;
    }
    try {
      const result = await api<{ saved: boolean }>(`/saved-jobs/${job.id}/toggle`, { method: 'POST' });
      setSaved(result.saved);
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Could not save job');
    }
  };

  const runAi = async (kind: 'analyze' | 'tailor-cv' | 'cover-letter') => {
    setAiBusy(kind);
    setAiError(null);
    try {
      if (kind === 'analyze') {
        const data = await api<AnalyzeResponse>(`/ai/jobs/${job.id}/analyze`, { method: 'POST' });
        setAnalysis(data.analysis);
      } else if (kind === 'tailor-cv') {
        await api<GenerateResponse>(`/ai/jobs/${job.id}/tailor-cv`, { method: 'POST' });
        const documentData = await api<DocumentsResponse>('/documents');
        setDocuments(documentData.documents);
        setAiError(null);
        setAnalysis('A tailored CV was generated and added to your documents.');
      } else {
        const data = await api<GenerateResponse>(`/ai/jobs/${job.id}/cover-letter`, {
          method: 'POST',
          body: { notes: coverLetter || undefined },
        });
        if (data.body) setCoverLetter(data.body);
        setAnalysis('Cover letter draft ready. Review it below before applying.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        requireLogin();
        return;
      }
      setAiError(err instanceof Error ? err.message : 'AI request failed');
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
      setApplyError(err instanceof Error ? err.message : 'Could not submit application');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">
        Back to jobs
      </Link>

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
                  <option value="">{primaryCv ? 'Use my primary CV' : 'No document selected'}</option>
                  {documents
                    .filter((document) => document.kind === 'cv')
                    .map((document) => (
                      <option key={document.id} value={document.id}>
                        {document.file_name}{document.is_primary_cv ? ' (primary)' : ''}
                      </option>
                    ))}
                </select>
                {documents.length === 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    Upload a CV in <Link to="/documents" className="text-brand-600">Documents</Link> before applying.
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
              {analysis && (
                <div className="mt-3">
                  <Alert variant="info">{analysis}</Alert>
                </div>
              )}

              <button type="submit" className="btn-primary mt-5 w-full" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit application'}
              </button>
            </form>
          ) : (
            <div className="card px-5 py-5">
              <h2 className="text-base font-semibold text-slate-900">Interested in this role?</h2>
              <p className="mt-1 text-sm text-slate-500">Log in as a job seeker to apply.</p>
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