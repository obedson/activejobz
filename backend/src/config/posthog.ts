import { PostHog } from 'posthog-node';
import { env } from './env.js';

function createPostHog(): PostHog | null {
  const missing: string[] = [];
  if (!env.posthog.token) missing.push('POSTHOG_PROJECT_TOKEN');
  if (!env.posthog.host) missing.push('POSTHOG_HOST');

  if (missing.length > 0) {
    if (!env.isProduction) {
      for (const name of missing) {
        console.warn(
          `[posthog] ${name} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${name} is configured`,
        );
      }
    }
    return null;
  }

  return new PostHog(env.posthog.token, {
    host: env.posthog.host,
    enableExceptionAutocapture: true,
    // Native PostHog Logs (OTLP under the hood). Only records emitted through `posthogLogger` are sent.
    logs: { serviceName: 'activejobz-api' },
  });
}

/**
 * Single PostHog client for the process. `null` when PostHog is not configured,
 * so call sites must guard: `posthog?.capture({ distinctId, event, properties })`.
 */
export const posthog: PostHog | null = createPostHog();

/**
 * Dedicated logger for PostHog Logs. `null` when PostHog is not configured. Only lines emitted
 * through it are exported; the app's existing console output is not routed here.
 * Inside an authenticated request it inherits the person from the request context.
 * Never pass secrets, request bodies or user data (email, name) as attributes.
 * To export more, call `posthogLogger?.info(...)` / `.warn(...)` / `.error(...)` next to existing log lines.
 */
export const posthogLogger = posthog ? posthog.logger : null;

interface IdentifiableUser {
  id: number;
  email: string;
  role: string;
  firstName?: string;
  lastName?: string;
}

/**
 * Ties a signed-in user to their person profile. The distinct id is the stable
 * numeric users.id (as a string); email, name and role are person properties.
 * Call it when a session is issued (login, register, Google sign-in), not per request.
 */
export function identifyUser(user: IdentifiableUser): void {
  if (!posthog || !Number.isInteger(user.id) || user.id <= 0) return;
  try {
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
    posthog.identify({
      distinctId: String(user.id),
      properties: {
        email: user.email,
        role: user.role,
        ...(name ? { name } : {}),
      },
    });
  } catch {
    // Analytics must never fail the request.
  }
}

export async function shutdownPostHog(): Promise<void> {
  if (!posthog) return;
  try {
    await posthog.shutdown(3000);
  } catch {
    // Analytics must never block or fail process shutdown.
  }
}
