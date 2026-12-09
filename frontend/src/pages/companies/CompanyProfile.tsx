import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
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
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-on-primary-fixed-variant">
        <Icon name="arrow_back" className="text-[18px]" />
        Back to jobs
      </Link>

      <div className="card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low font-display text-2xl font-bold text-primary"
          >
            {company.company_name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="break-words font-display text-2xl font-bold text-on-surface">{company.company_name}</h1>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-on-surface-variant">
              {company.industry && <span className="badge bg-surface-container-low text-on-surface-variant">{company.industry}</span>}
              {company.company_size && <span className="badge bg-surface-container-low text-on-surface-variant">{company.company_size} employees</span>}
              {company.location && <span className="badge bg-surface-container-low text-on-surface-variant">{company.location}</span>}
            </div>
            {websiteHref && (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex max-w-full items-center gap-1 break-all text-sm font-semibold text-primary hover:text-on-primary-fixed-variant"
              >
                <span className="min-w-0 break-all">{websiteHref}</span>
                <Icon name="open_in_new" className="shrink-0 text-[15px]" />
              </a>
            )}
          </div>
        </div>
        {company.description && (
          <p className="mt-5 whitespace-pre-line break-words border-t border-outline-variant/60 pt-5 text-sm leading-6 text-on-surface-variant">
            {company.description}
          </p>
        )}
      </div>

      <section>
        <h2 className="font-display text-xl font-bold text-on-surface">
          Open roles <span className="text-sm font-normal text-on-surface-variant tabular-nums">({jobs.length})</span>
        </h2>
        <div className="mt-4">
          {jobs.length === 0 ? (
            <EmptyState
              icon="work_outline"
              title="No open roles"
              description={`${company.company_name} has no published openings right now.`}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
