import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import type { Company } from '../../lib/types';
import Alert from '../../components/Alert';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';

interface CompanyResponse {
  company: Company;
}

export default function EmployerCompany() {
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

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      setLoading(true);
      setError(null);
      try {
        const data = await api<CompanyResponse>('/employer/company');
        if (cancelled) return;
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
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load company profile');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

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
      setError(err instanceof Error ? err.message : 'Could not save company profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner full />;
  if (error && !company) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Company profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          This information appears on your public company page and job listings.
        </p>
      </div>

      {notice && <div className="mb-4"><Alert variant="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}

      <form onSubmit={save} className="card px-5 py-5">
        <div className="grid gap-4 sm:grid-cols-2">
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

        <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300"
            checked={form.isPublished}
            onChange={(event) => setForm((prev) => ({ ...prev, isPublished: event.target.checked }))}
          />
          Publish my company profile and open jobs
        </label>

        <div className="mt-5 flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save company profile'}
          </button>
          {company?.company_slug && form.isPublished && (
            <Link to={`/companies/${company.company_slug}`} className="text-sm font-medium text-brand-600 hover:text-brand-700">
              View public page
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}