import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';
import type { JobSummary } from '../../lib/types';
import JobCard from '../../components/JobCard';
import Spinner from '../../components/Spinner';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/PageHeader';

interface SavedResponse {
  jobs: JobSummary[];
}

export default function SavedJobs() {
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<SavedResponse>('/saved-jobs');
      setJobs(data.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load saved jobs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const remove = async (jobId: number) => {
    setRemovingId(jobId);
    try {
      await api(`/saved-jobs/${jobId}/toggle`, { method: 'POST' });
      setJobs((previous) => previous.filter((job) => job.id !== jobId));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : 'Could not remove job');
      }
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Saved jobs"
        subtitle="Roles you bookmarked for later."
        actions={<Link to="/jobs" className="btn-primary">Find more jobs</Link>}
      />

      {loading ? (
        <Spinner full />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No saved jobs"
          description="Save roles you are interested in and they will appear here."
          action={<Link to="/jobs" className="btn-primary">Browse jobs</Link>}
        />
      ) : (
        <div className="grid gap-4">
          {jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              footer={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="btn-secondary px-3 py-1.5 text-xs"
                    disabled={removingId === job.id}
                    onClick={() => remove(job.id)}
                  >
                    {removingId === job.id ? 'Removing...' : 'Remove'}
                  </button>
                  <Link to={`/jobs/${job.id}`} className="text-xs font-medium text-brand-600 hover:text-brand-700">
                    View and apply
                  </Link>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}