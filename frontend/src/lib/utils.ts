import type { ApplicationStatus, EmploymentType, WorkMode } from './types';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function formatDate(value?: string | null): string {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatMoney(min?: number | null, max?: number | null, currency = 'NGN'): string {
  if (min === null || min === undefined) return 'Not disclosed';
  const code = currency || 'NGN';
  const format = (value: number) => `${code} ${value.toLocaleString('en-NG')}`;
  if (max === null || max === undefined) return `${format(min)}+`;
  if (min === max) return format(min);
  return `${format(min)} - ${format(max)}`;
}

export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  internship: 'Internship',
  temporary: 'Temporary',
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On site',
};

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  rejected: 'Rejected',
  hired: 'Hired',
};

export const STATUS_STYLES: Record<ApplicationStatus, string> = {
  submitted: 'bg-surface-container text-on-surface-variant',
  under_review: 'bg-amber-100 text-amber-800',
  shortlisted: 'bg-primary-fixed text-on-primary-fixed-variant',
  rejected: 'bg-error-container text-on-error-container',
  hired: 'bg-tertiary-fixed/50 text-on-tertiary-fixed-variant',
};

const PROVIDER_LABELS: Record<string, string> = {
  crawl4ai_remoteok: 'RemoteOK',
  crawl4ai_indeed: 'Indeed',
  crawl4ai_weworkremotely: 'We Work Remotely',
  crawl4ai_hn: 'Hacker News',
  anyapi_linkedin: 'LinkedIn',
  treg_broad_search: 'Market Search',
  greenhouse: 'Greenhouse',
  ashby: 'Ashby',
  smartrecruiters: 'SmartRecruiters',
  lever: 'Lever',
  lever_eu: 'Lever',
  workable: 'Workable',
};

export function providerLabel(provider?: string | null): string {
  if (!provider) return 'External';
  return PROVIDER_LABELS[provider] ?? provider;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInitials(firstName?: string | null, lastName?: string | null): string {
  const first = (firstName ?? '').trim().charAt(0).toUpperCase();
  const last = (lastName ?? '').trim().charAt(0).toUpperCase();
  return `${first}${last}` || 'AJ';
}
