import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { JobSummary } from '../lib/types';
import { EMPLOYMENT_LABELS, WORK_MODE_LABELS, formatDate, formatMoney } from '../lib/utils';
import Icon from './Icon';

export default function JobCard({ job, footer }: { job: JobSummary; footer?: ReactNode }) {
  const workModeLabel = job.work_mode ? (WORK_MODE_LABELS[job.work_mode] ?? job.work_mode) : null;
  const companyName = job.company?.name ?? job.companyName ?? 'Company';
  const companyInitial = companyName.trim().charAt(0).toUpperCase() || 'C';

  return (
    <article className="card-interactive flex min-w-0 flex-col overflow-hidden">
      <Link to={`/jobs/${job.id}`} className="block min-w-0 flex-1 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low font-display text-base font-bold text-primary"
            >
              {companyInitial}
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-display text-base font-semibold text-on-surface">{job.title}</h3>
              <p className="mt-0.5 truncate text-sm text-on-surface-variant">{companyName}</p>
            </div>
          </div>
          {workModeLabel && (
            <span className="badge shrink-0 bg-primary-fixed/70 text-on-primary-fixed-variant">
              {workModeLabel}
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-on-surface-variant">
          {job.location && (
            <span className="inline-flex items-center gap-1">
              <Icon name="location_on" className="text-[15px] text-outline" />
              {job.city ? `${job.city}, ` : ''}{job.location}
            </span>
          )}
          {job.employment_type && (
            <span className="inline-flex items-center gap-1">
              <Icon name="schedule" className="text-[15px] text-outline" />
              {EMPLOYMENT_LABELS[job.employment_type] ?? job.employment_type}
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-medium text-on-surface tabular-nums">
            <Icon name="payments" className="text-[15px] text-outline" />
            {formatMoney(job.salary_min, job.salary_max, job.salary_currency)}
          </span>
          {job.published_at && (
            <span className="inline-flex items-center gap-1 text-outline">
              · {formatDate(job.published_at)}
            </span>
          )}
        </div>
      </Link>
      {footer && (
        <div className="border-t border-outline-variant/70 bg-surface-container-low/60 px-5 py-3">
          {footer}
        </div>
      )}
    </article>
  );
}
