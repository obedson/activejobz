import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import ChangePasswordCard from '../../components/ChangePasswordCard';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import PageHeader from '../../components/PageHeader';
import Spinner from '../../components/Spinner';
import { api, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { Company } from '../../lib/types';

interface CompanyResponse {
  company: Company;
}

export default function EmployerCompany() {
  usePageTitle('Company profile');
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    companyName: '',
    industry: '',
    companySize: '',
    website: '',
    description: '',
    location: '',
    isPublished: true,
  });

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<CompanyResponse>('/employer/company', { signal });
      const value = data.company;
      setCompany(value);
      setForm({
        companyName: value.company_name ?? '',
        industry: value.industry ?? '',
        companySize: value.company_size ?? '',
        website: value.website ?? '',
        description: value.description ?? '',
        location: value.location ?? '',
        isPublished: value.is_published !== 0,
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(formatApiError(err, 'Failed to load company profile'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const data = await api<CompanyResponse>('/employer/company', {
        method: 'PUT',
        body: {
          companyName: form.companyName.trim(),
          industry: form.industry.trim() || null,
          companySize: form.companySize.trim() || null,
          website: form.website.trim() || null,
          description: form.description.trim() || null,
          location: form.location.trim() || null,
          isPublished: form.isPublished,
        },
      });
      setCompany(data.company);
      setNotice('Company profile saved.');
    } catch (err) {
      setError(formatApiError(err, 'Could not save company profile'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner full />;
  if (error && !company) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Company profile"
        subtitle="This information appears on your public company page and job listings."
      />

      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <form onSubmit={save} className="card p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="companyName">Company name</label>
            <input
              id="companyName"
              className="input"
              required
              value={form.companyName}
              onChange={(event) => setForm((prev) => ({ ...prev, companyName: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="industry">Industry</label>
            <input
              id="industry"
              className="input"
              value={form.industry}
              onChange={(event) => setForm((prev) => ({ ...prev, industry: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="companySize">Company size</label>
            <input
              id="companySize"
              className="input"
              placeholder="e.g. 11-50"
              value={form.companySize}
              onChange={(event) => setForm((prev) => ({ ...prev, companySize: event.target.value }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="location">Location</label>
            <input
              id="location"
              className="input"
              value={form.location}
              onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="website">Website</label>
            <input
              id="website"
              className="input"
              type="url"
              placeholder="https://example.com"
              value={form.website}
              onChange={(event) => setForm((prev) => ({ ...prev, website: event.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="description">Description</label>
            <textarea
              id="description"
              className="input min-h-28"
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            />
          </div>
        </div>

        <label htmlFor="isPublished" className="mt-4 flex items-center gap-2 text-sm text-on-surface">
          <input
            id="isPublished"
            type="checkbox"
            className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary-container"
            checked={form.isPublished}
            onChange={(event) => setForm((prev) => ({ ...prev, isPublished: event.target.checked }))}
          />
          Publish my company profile and open jobs
        </label>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save company profile'}
          </button>
          {company?.company_slug && form.isPublished && (
            <Link
              to={`/companies/${company.company_slug}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant"
            >
              View public page
              <Icon name="open_in_new" className="text-[16px]" />
            </Link>
          )}
        </div>
      </form>

      <ChangePasswordCard />
    </div>
  );
}
