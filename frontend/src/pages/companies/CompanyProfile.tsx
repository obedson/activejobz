import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';
import type { Company, JobSummary } from '../../lib/types';
import JobCard from '../../components/JobCard';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';

interface CompanyResponse {
  company: Company & { jobs?: JobSummary[] };
}

export default function CompanyProfile() {
  const { slug } = useParams<{ slug: string }>();
  const [company, setCompany] = useState<(Company & { jobs?: JobSummary[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      setLoading(true);
      setNotFound(false);
      try {
        const data = await api<CompanyResponse>(`/companies/${slug}`);
        if (cancelled) return;
        setCompany(data.company);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setError(err instanceof Error ? err.message : 'Failed to load company');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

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
        <ErrorState message={error ?? 'Failed to load company'} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const jobs = company.jobs ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">Back to jobs</Link>

      <div className="card mt-4 px-6 py-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xl font-bold text-brand-700">
            {company.company_name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-900">{company.company_name}</h1>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {company.industry && <span>{company.industry}</span>}
              {company.company_size && <span>{company.company_size} employees</span>}
              {company.location && <span>{company.location}</span>}
            </div>
            {company.website && (
              <a
                href={company.website}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-sm font-medium text-brand-600 hover:text-brand-700"
              >
                {company.website}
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
          Open roles <span className="text-sm font-normal text-slate-500">({jobs.length})</span>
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