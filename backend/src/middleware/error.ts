import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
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
  _req: Request,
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
  }

  if (err instanceof SyntaxError && 'body' in err) {
    send(res, 400, { message: 'Invalid JSON body' });
    return;
  }

  if (!env.isProduction) {
    console.error('[error]', err);
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  send(res, 500, { message: env.isProduction ? 'Internal server error' : message });
}