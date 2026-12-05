import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ErrorState from '../components/ErrorState';
import JobCard from '../components/JobCard';
import Spinner from '../components/Spinner';
import { api, formatApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { usePageTitle } from '../lib/useTitle';
import type { Company, JobSummary, PageMeta } from '../lib/types';

interface JobsResponse {
  jobs: JobSummary[];
  meta: PageMeta;
}

interface CompaniesResponse {
  companies: Company[];
}

export default function Home() {
  usePageTitle();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [keyword, setKeyword] = useState('');
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [jobData, companyData] = await Promise.all([
        api<JobsResponse>('/jobs?limit=6', { signal }),
        api<CompaniesResponse>('/companies', { signal }),
      ]);
      setJobs(jobData.jobs);
      setCompanies(companyData.companies.slice(0, 6));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(formatApiError(err, 'Failed to load homepage'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const search = (event: FormEvent) => {
    event.preventDefault();
    const query = keyword.trim();
    navigate(query ? `/jobs?search=${encodeURIComponent(query)}` : '/jobs');
  };

  return (
    <div>
      <section className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50/70">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              Active Jobs Zone
            </span>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Find work that fits your profile
            </h1>
            <p className="mt-4 text-lg leading-7 text-slate-600">
              Active Jobs Zone matches your skills and experience to the right roles, keeps your CV and
              documents in one place, and pairs employer vacancies with AI-assisted job discovery.
            </p>
            <form onSubmit={search} className="mt-8 flex flex-col gap-3 sm:flex-row">
              <input
                className="input flex-1"
                placeholder="Job title, skill or company"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                aria-label="Search jobs"
              />
              <button type="submit" className="btn-primary">Search jobs</button>
            </form>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to={user ? (user.role === 'employer' ? '/employer' : '/dashboard') : '/register?role=job_seeker'}
                className="btn-secondary"
              >
                {user?.role === 'employer' ? 'Employer dashboard' : user ? 'Seeker dashboard' : 'Browse as job seeker'}
              </Link>
              <Link
                to={user?.role === 'employer' ? '/employer/jobs/new' : user ? '/discover' : '/register?role=employer'}
                className="btn-secondary"
              >
                {user?.role === 'employer' ? 'Post a job' : user ? 'AI Job Search' : 'Post a job'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-slate-900">Featured jobs</h2>
          <Link to="/jobs" className="text-sm font-medium text-brand-600 hover:text-brand-700">
            See all jobs
          </Link>
        </div>
        {loading ? (
          <Spinner full />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : jobs.length === 0 ? (
          <p className="card px-6 py-10 text-center text-sm text-slate-600">No open jobs yet. Check back soon.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )}
      </section>

      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <h2 className="mb-6 text-xl font-semibold text-slate-900">Hiring companies</h2>
          {loading ? (
            <Spinner />
          ) : error ? (
            <p className="text-sm text-slate-600">Companies could not be loaded while offline.</p>
          ) : companies.length === 0 ? (
            <p className="text-sm text-slate-600">No companies have published their profile yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {companies.map((company) => (
                <Link
                  key={company.employer_id}
                  to={`/companies/${company.company_slug}`}
                  className="card block px-5 py-4 transition hover:border-brand-500 hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-sm font-bold text-brand-700"
                    >
                      {company.company_name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-slate-900">{company.company_name}</h3>
                      <p className="truncate text-xs text-slate-600">{company.industry ?? 'Company'}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-600">
                    {company.open_jobs ?? 0} open job{(company.open_jobs ?? 0) === 1 ? '' : 's'}
                    {company.location ? ` · ${company.location}` : ''}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="border-t border-slate-200">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="card flex flex-col items-start gap-4 bg-brand-600 px-6 py-8 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold">For employers</h2>
              <p className="mt-1 text-sm text-brand-50">
                Post a vacancy, review matched applicants and track your hiring pipeline.
              </p>
            </div>
            <Link
              to={user?.role === 'employer' ? '/employer/jobs/new' : '/register?role=employer'}
              className="btn bg-white text-brand-700 hover:bg-brand-50"
            >
              {user?.role === 'employer' ? 'Post a job' : 'Create employer account'}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
