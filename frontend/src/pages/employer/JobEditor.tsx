import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import PageHeader from '../../components/PageHeader';
import Spinner from '../../components/Spinner';
import { ApiError, api, formatApiError } from '../../lib/api';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '../../lib/analytics';
import { usePageTitle } from '../../lib/useTitle';
import type { EmploymentType, JobStatus, WorkMode } from '../../lib/types';

interface EmployerJob {
  id: number;
  title: string;
  description: string;
  requirements: string | null;
  responsibilities: string | null;
  employment_type: EmploymentType | null;
  work_mode: WorkMode | null;
  location: string | null;
  city: string | null;
  country: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  status: JobStatus;
  expires_at: string | null;
}

interface JobResponse {
  job: EmployerJob;
}

const EMPLOYMENT_OPTIONS: Array<{ value: EmploymentType; label: string }> = [
  { value: 'full_time', label: 'Full time' },
  { value: 'part_time', label: 'Part time' },
  { value: 'contract', label: 'Contract' },
  { value: 'internship', label: 'Internship' },
  { value: 'temporary', label: 'Temporary' },
];

const MODE_OPTIONS: Array<{ value: WorkMode; label: string }> = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On site' },
];

function formatDatetimeLocal(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.slice(0, 16).replace(' ', 'T');
}

export default function EmployerJobEditor() {
  const { id } = useParams<{ id: string }>();
  const editing = Boolean(id);
  const numericId = Number(id);
  const validEditId = !editing || (Number.isInteger(numericId) && numericId > 0);
  const navigate = useNavigate();

  usePageTitle(editing ? 'Edit job listing' : 'New job listing');

  const [loading, setLoading] = useState(editing && validEditId);
  const [notFound, setNotFound] = useState(!validEditId);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    requirements: '',
    responsibilities: '',
    employmentType: '' as '' | EmploymentType,
    workMode: '' as '' | WorkMode,
    location: '',
    city: '',
    country: '',
    salaryMin: '',
    salaryMax: '',
    salaryCurrency: 'NGN',
    status: 'draft' as JobStatus,
    expiresAt: '',
  });
  const intent = useRef<JobStatus>('draft');

  const load = useCallback(async () => {
    if (!editing || !validEditId) return;
    setLoading(true);
    setNotFound(false);
    setLoadError(null);
    try {
      const data = await api<JobResponse>(`/employer/jobs/${numericId}`);
      const job = data.job;
      setForm({
        title: job.title,
        description: job.description,
        requirements: job.requirements ?? '',
        responsibilities: job.responsibilities ?? '',
        employmentType: job.employment_type ?? '',
        workMode: job.work_mode ?? '',
        location: job.location ?? '',
        city: job.city ?? '',
        country: job.country ?? '',
        salaryMin: job.salary_min != null ? String(job.salary_min) : '',
        salaryMax: job.salary_max != null ? String(job.salary_max) : '',
        salaryCurrency: job.salary_currency || 'NGN',
        status: job.status,
        expiresAt: formatDatetimeLocal(job.expires_at),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setLoadError(formatApiError(err, 'Failed to load job'));
    } finally {
      setLoading(false);
    }
  }, [editing, validEditId, numericId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (form.title.trim().length < 3) {
      setError('Job title must be at least 3 characters');
      return;
    }
    if (form.description.trim().length < 10) {
      setError('Description must be at least 10 characters');
      return;
    }
    const minSal = form.salaryMin ? Number(form.salaryMin) : null;
    const maxSal = form.salaryMax ? Number(form.salaryMax) : null;
    if (minSal != null && maxSal != null && maxSal < minSal) {
      setError('Maximum salary must be greater than or equal to minimum salary');
      return;
    }
    if (form.salaryCurrency.trim().length !== 3) {
      setError('Currency must be a 3-letter ISO code (e.g. NGN, USD)');
      return;
    }

    setSaving(true);
    try {
      const chosenStatus = intent.current;
      const payload = {
        title: form.title.trim(),
        description: form.description,
        requirements: form.requirements || null,
        responsibilities: form.responsibilities || null,
        employmentType: form.employmentType || null,
        workMode: form.workMode || null,
        location: form.location || null,
        city: form.city || null,
        country: form.country || null,
        salaryMin: minSal,
        salaryMax: maxSal,
        salaryCurrency: form.salaryCurrency.trim().toUpperCase(),
        status: editing ? chosenStatus : chosenStatus === 'published' ? 'published' : 'draft',
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      };
      if (editing) {
        await api(`/employer/jobs/${numericId}`, { method: 'PATCH', body: payload });
      } else {
        await api('/employer/jobs', { method: 'POST', body: payload });
      }
      if (chosenStatus === 'published') {
        trackAnalyticsEvent(ANALYTICS_EVENTS.JOB_POSTED, {
          job_id: editing ? numericId : null,
          is_new: !editing,
          status: chosenStatus,
        });
      }
      navigate('/employer/jobs');
    } catch (err) {
      setError(formatApiError(err, 'Could not save job'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner full />;
  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState title="Job not found" message="This job does not exist or belongs to another employer." />
        <div className="mt-4 text-center">
          <Link to="/employer/jobs" className="btn-secondary">Back to jobs</Link>
        </div>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState message={loadError} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/employer/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        Back to jobs
      </Link>

      <PageHeader
        title={editing ? 'Edit job listing' : 'New job listing'}
        subtitle={
          editing
            ? 'Update the details or lifecycle status of this listing.'
            : 'Fill in the role details. You can save a draft and publish later.'
        }
      />

      {error && <Alert variant="error">{error}</Alert>}

      <form onSubmit={submit} className="card p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="title">Job title</label>
            <input
              id="title"
              className="input"
              required
              minLength={3}
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="employmentType">Employment type</label>
            <select
              id="employmentType"
              className="input"
              value={form.employmentType}
              onChange={(event) => setForm((prev) => ({ ...prev, employmentType: event.target.value as EmploymentType | '' }))}
            >
              <option value="">Not specified</option>
              {EMPLOYMENT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="workMode">Work mode</label>
            <select
              id="workMode"
              className="input"
              value={form.workMode}
              onChange={(event) => setForm((prev) => ({ ...prev, workMode: event.target.value as WorkMode | '' }))}
            >
              <option value="">Not specified</option>
              {MODE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="location">Location</label>
            <input
              id="location"
              className="input"
              placeholder="State / Region"
              value={form.location}
              onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="city">City</label>
            <input
              id="city"
              className="input"
              value={form.city}
              onChange={(event) => setForm((prev) => ({ ...prev, city: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="country">Country</label>
            <input
              id="country"
              className="input"
              value={form.country}
              onChange={(event) => setForm((prev) => ({ ...prev, country: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="salaryMin">Salary min</label>
            <input
              id="salaryMin"
              className="input"
              type="number"
              min="0"
              value={form.salaryMin}
              onChange={(event) => setForm((prev) => ({ ...prev, salaryMin: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="salaryMax">Salary max</label>
            <input
              id="salaryMax"
              className="input"
              type="number"
              min="0"
              value={form.salaryMax}
              onChange={(event) => setForm((prev) => ({ ...prev, salaryMax: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="salaryCurrency">Currency</label>
            <input
              id="salaryCurrency"
              className="input"
              minLength={3}
              maxLength={3}
              required
              value={form.salaryCurrency}
              onChange={(event) => setForm((prev) => ({ ...prev, salaryCurrency: event.target.value.toUpperCase() }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="status">Status</label>
            <select
              id="status"
              className="input"
              value={form.status}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value as JobStatus }))}
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              {editing && <option value="closed">Closed</option>}
              {editing && <option value="archived">Archived</option>}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="expiresAt">Application deadline</label>
            <input
              id="expiresAt"
              className="input"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(event) => setForm((prev) => ({ ...prev, expiresAt: event.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="description">Description</label>
            <textarea
              id="description"
              className="input min-h-32"
              required
              minLength={10}
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="requirements">Requirements</label>
            <textarea
              id="requirements"
              className="input min-h-24"
              value={form.requirements}
              onChange={(event) => setForm((prev) => ({ ...prev, requirements: event.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="responsibilities">Responsibilities</label>
            <textarea
              id="responsibilities"
              className="input min-h-24"
              value={form.responsibilities}
              onChange={(event) => setForm((prev) => ({ ...prev, responsibilities: event.target.value }))}
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="btn-primary"
            disabled={saving}
            onClick={() => { intent.current = form.status; }}
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
          {form.status !== 'published' && (
            <button
              type="submit"
              className="btn-secondary"
              disabled={saving}
              onClick={() => { intent.current = 'published'; }}
            >
              {saving ? 'Saving...' : 'Publish'}
            </button>
          )}
          <Link to="/employer/jobs" className="btn-secondary">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
