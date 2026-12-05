import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import JobCard from '../../components/JobCard';
import Spinner from '../../components/Spinner';
import { api, ApiError, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { Company, JobSummary } from '../../lib/types';

interface CompanyResponse {
  company: Company & { jobs?: JobSummary[] };
}

function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export default function CompanyProfile() {
  const { slug } = useParams<{ slug: string }>();
  const [company, setCompany] = useState<(Company & { jobs?: JobSummary[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  usePageTitle(company?.company_name ?? 'Company profile');

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const data = await api<CompanyResponse>(`/companies/${slug}`, { signal });
      setCompany(data.company);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(formatApiError(err, 'Failed to load company'));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) return <Spinner full />;
  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState title="Company not found" message="This company profile does not exist." />
      </div>
    );
  }
  if (error || !company) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState message={error ?? 'Failed to load company'} onRetry={() => void load()} />
      </div>
    );
  }

  const jobs = company.jobs ?? [];
  const websiteHref = safeExternalUrl(company.website);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">Back to jobs</Link>

      <div className="card mt-4 px-6 py-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xl font-bold text-brand-700"
          >
            {company.company_name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-900">{company.company_name}</h1>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {company.industry && <span>{company.industry}</span>}
              {company.company_size && <span>{company.company_size} employees</span>}
              {company.location && <span>{company.location}</span>}
            </div>
            {websiteHref && (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-sm font-medium text-brand-600 hover:text-brand-700"
              >
                {websiteHref}
              </a>
            )}
          </div>
        </div>
        {company.description && (
          <p className="mt-5 whitespace-pre-line text-sm leading-6 text-slate-700">{company.description}</p>
        )}
      </div>

      <section className="mt-8">
        <h2 className="text-xl font-semibold text-slate-900">
          Open roles <span className="text-sm font-normal text-slate-600">({jobs.length})</span>
        </h2>
        <div className="mt-4">
          {jobs.length === 0 ? (
            <EmptyState
              title="No open roles"
              description={`${company.company_name} has no published openings right now.`}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {jobs.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
