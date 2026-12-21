import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { posthog } from '../config/posthog.js';
import { ApiError } from '../utils/ApiError.js';

interface ErrorBody {
  message: string;
  details?: unknown;
}

function send(res: Response, status: number, body: ErrorBody): void {
  res.status(status).json({ error: body });
}

export function notFoundHandler(req: Request, res: Response): void {
  send(res, 404, { message: `Not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    send(res, 400, { message: 'Validation failed', details: err.flatten() });
    return;
  }

  if (err instanceof ApiError) {
    send(res, err.status, { message: err.message, details: err.details });
    return;
  }

  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: string }).code;
    if (code === 'LIMIT_FILE_SIZE') {
      send(res, 413, { message: 'File exceeds the maximum allowed size' });
      return;
    }
    if (code === 'LIMIT_UNEXPECTED_FILE' || code === 'LIMIT_FILE_COUNT') {
      send(res, 400, { message: 'Unexpected or too many uploaded files' });
      return;
    }
    if (code === 'ER_DUP_ENTRY') {
      send(res, 409, { message: 'A record with this value already exists' });
      return;
    }
    if (code === 'ER_TRUNCATED_WRONG_VALUE' || code === 'ER_WRONG_VALUE' || code === 'ER_BAD_NULL_ERROR') {
      send(res, 400, { message: 'Invalid field format or value' });
      return;
    }
  }

  if (err instanceof SyntaxError && 'body' in err) {
    send(res, 400, { message: 'Invalid JSON body' });
    return;
  }

  // Unexpected (unhandled) error: report to PostHog.
  try {
    posthog?.captureException(err, {
      distinctId: req.user?.id !== undefined ? String(req.user.id) : 'anonymous-server',
    });
  } catch {
    // Analytics must never break error handling.
  }

  if (env.isProduction) {
    console.error('[error]', err instanceof Error ? err.message : 'Unknown error');
  } else {
    console.error('[error]', err);
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  send(res, 500, { message: env.isProduction ? 'Internal server error' : message });
}
