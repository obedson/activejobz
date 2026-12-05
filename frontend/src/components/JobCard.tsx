import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { JobSummary } from '../lib/types';
import { EMPLOYMENT_LABELS, WORK_MODE_LABELS, formatMoney } from '../lib/utils';

export default function JobCard({ job, footer }: { job: JobSummary; footer?: ReactNode }) {
  const workModeLabel = job.work_mode ? (WORK_MODE_LABELS[job.work_mode] ?? job.work_mode) : null;
  const companyName = job.company?.name ?? job.companyName ?? 'Company';

  return (
    <div className="card overflow-hidden transition hover:border-brand-500 hover:shadow-md">
      <Link to={`/jobs/${job.id}`} className="block px-5 py-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-slate-900">{job.title}</h3>
            <p className="mt-0.5 truncate text-sm text-slate-600">{companyName}</p>
          </div>
          {workModeLabel && (
            <span className="badge shrink-0 bg-slate-100 text-slate-700">{workModeLabel}</span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          {job.location && <span>{job.city ? `${job.city}, ` : ''}{job.location}</span>}
          {job.employment_type && <span>{EMPLOYMENT_LABELS[job.employment_type] ?? job.employment_type}</span>}
          <span>{formatMoney(job.salary_min, job.salary_max, job.salary_currency)}</span>
        </div>
      </Link>
      {footer && <div className="border-t border-slate-100 bg-slate-50 px-5 py-2.5">{footer}</div>}
    </div>
  );
}
