import posthog from 'posthog-js';
import type { AuthUser } from './types';

const apiKey = (import.meta.env.VITE_POSTHOG_KEY ?? '').trim();
const apiHost = (import.meta.env.VITE_POSTHOG_HOST ?? 'https://us.i.posthog.com').trim();

export const ANALYTICS_EVENTS = {
  JOBSEEKER_REGISTERED: 'jobseeker_registered',
  EMPLOYER_REGISTERED: 'employer_registered',
  JOB_POSTED: 'job_posted',
  JOB_VIEWED: 'job_viewed',
  JOB_SAVED: 'job_saved',
  APPLICATION_STARTED: 'application_started',
  APPLICATION_SUBMITTED: 'application_submitted',
  APPLICATION_COMPLETED: 'application_completed',
} as const;

let initialised = false;

export function initAnalytics(): void {
  if (initialised || !apiKey) return;
  initialised = true;
  posthog.init(apiKey, {
    api_host: apiHost,
    capture_pageview: false,
    capture_pageleave: false,
    persistence: 'localStorage+cookie',
  });
}

export function identifyAnalytics(user: AuthUser | null): void {
  if (!initialised || !user?.id) return;
  posthog.identify(String(user.id), {
    email: user.email,
    role: user.role,
    first_name: user.firstName,
    last_name: user.lastName,
  });
}

export function resetAnalytics(): void {
  if (!initialised) return;
  posthog.reset();
}

export function trackAnalyticsEvent(event: string, properties: Record<string, unknown> = {}): void {
  if (!initialised) return;
  posthog.capture(event, properties);
}

export function trackAnalyticsPageView(path: string): void {
  if (!initialised) return;
  posthog.capture('$pageview', { $current_url: window.location.href, path });
}
