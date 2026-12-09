import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ErrorState from '../components/ErrorState';
import Icon from '../components/Icon';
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
      <section className="border-b border-outline-variant bg-gradient-to-b from-surface-container-lowest via-background to-surface-container-low/70">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-fixed px-3 py-1 text-xs font-semibold text-on-primary-fixed">
              <Icon name="verified" className="text-[14px]" filled />
              Active Jobz
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-on-surface sm:text-5xl sm:leading-[1.12]">
              Find work that fits your profile
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-on-surface-variant sm:text-lg">
              Active Jobz matches your skills and experience to verified employer vacancies, keeps your CV and
              documents in one vault, and pairs direct applications with AI-assisted job discovery.
            </p>

            <form onSubmit={search} className="card mt-8 flex flex-col gap-2.5 p-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-outline" />
                <input
                  className="w-full rounded-lg border-0 bg-transparent py-2.5 pl-10 pr-3 text-sm text-on-surface placeholder-outline focus:ring-0"
                  placeholder="Job title, skill or company"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  aria-label="Search jobs"
                />
              </div>
              <button type="submit" className="btn-primary px-6 py-2.5">
                Search jobs
              </button>
            </form>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to={user ? (user.role === 'employer' ? '/employer' : '/dashboard') : '/register?role=job_seeker'}
                className="btn-secondary"
              >
                <Icon name="person" className="text-[18px] text-primary" />
                {user?.role === 'employer' ? 'Employer dashboard' : user ? 'Seeker dashboard' : 'Browse as job seeker'}
              </Link>
              <Link
                to={user?.role === 'employer' ? '/employer/jobs/new' : user ? '/discover' : '/register?role=employer'}
                className="btn-secondary"
              >
                <Icon name={user?.role === 'job_seeker' ? 'auto_awesome' : 'add_business'} className="text-[18px] text-secondary" />
                {user?.role === 'employer' ? 'Post a job' : user ? 'AI Job Search' : 'Post a job'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold text-on-surface">Featured jobs</h2>
              <p className="mt-0.5 text-xs text-on-surface-variant">Latest published roles from verified employers.</p>
            </div>
            <Link to="/jobs" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-primary hover:text-on-primary-fixed-variant">
              See all jobs
              <Icon name="arrow_forward" className="text-[16px]" />
            </Link>
          </div>
        {loading ? (
          <Spinner full />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : jobs.length === 0 ? (
          <p className="card px-6 py-10 text-center text-sm text-on-surface-variant">No open jobs yet. Check back soon.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )}
      </section>

      <section className="border-t border-outline-variant bg-surface-container-lowest">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6">
            <h2 className="font-display text-xl font-bold text-on-surface">Hiring companies</h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">Explore employer profiles and their open roles.</p>
          </div>
          {loading ? (
            <Spinner />
          ) : error ? (
            <p className="text-sm text-on-surface-variant">Companies could not be loaded right now.</p>
          ) : companies.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No companies have published their profile yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {companies.map((company) => (
                <Link
                  key={company.employer_id}
                  to={`/companies/${company.company_slug}`}
                  className="card-interactive block p-5"
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low font-display text-base font-bold text-primary"
                    >
                      {company.company_name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold text-on-surface">
                        {company.company_name}
                      </h3>
                      <p className="truncate text-xs text-on-surface-variant">{company.industry ?? 'Company'}</p>
                    </div>
                  </div>
                  <p className="mt-3.5 text-xs font-medium text-on-surface-variant tabular-nums">
                    {company.open_jobs ?? 0} open job{(company.open_jobs ?? 0) === 1 ? '' : 's'}
                    {company.location ? ` · ${company.location}` : ''}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="border-t border-outline-variant">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="card flex flex-col items-start gap-4 border-primary/20 bg-gradient-to-r from-primary to-secondary px-6 py-8 text-on-primary sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold">For employers</h2>
              <p className="mt-1 text-sm text-on-primary-container">
                Post a vacancy, review matched applicants, and track your hiring pipeline end to end.
              </p>
            </div>
            <Link
              to={user?.role === 'employer' ? '/employer/jobs/new' : '/register?role=employer'}
              className="btn shrink-0 bg-surface-container-lowest text-primary hover:bg-surface-container-low"
            >
              {user?.role === 'employer' ? 'Post a job' : 'Create employer account'}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
