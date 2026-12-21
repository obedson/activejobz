import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { posthog } from '../config/posthog.js';
import { ApiError } from '../utils/ApiError.js';

export type Role = 'job_seeker' | 'employer';

const VALID_ROLES = new Set<Role>(['job_seeker', 'employer']);

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: AuthUser): string {
  const options = { algorithm: 'HS256', expiresIn: env.jwt.expiresIn } as jwt.SignOptions;
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, env.jwt.secret, options);
}

export function verifyTokenWithMeta(token: string): { user: AuthUser; iat?: number } {
  const payload = jwt.verify(token, env.jwt.secret, {
    algorithms: ['HS256'],
  }) as jwt.JwtPayload;
  const id = Number(payload.id);
  const role = payload.role as Role;
  if (!Number.isInteger(id) || id <= 0 || !VALID_ROLES.has(role)) {
    throw ApiError.unauthorized('Invalid token payload');
  }
  return {
    user: {
      id,
      email: String(payload.email ?? ''),
      role,
    },
    iat: typeof payload.iat === 'number' ? payload.iat : undefined,
  };
}

export interface PendingGooglePayload {
  kind: 'google_pending';
  sub: string;
  email: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
}

export function signPendingGoogleToken(payload: PendingGooglePayload, expiresIn: string): string {
  const options = { algorithm: 'HS256', expiresIn } as jwt.SignOptions;
  return jwt.sign({ ...payload, kind: 'google_pending' }, env.jwt.secret, options);
}

export function verifyPendingGoogleToken(token: string): PendingGooglePayload {
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.jwt.secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  } catch {
    throw ApiError.unauthorized('This Google sign-in session has expired. Please sign in again.');
  }
  if (payload.kind !== 'google_pending' || typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
    throw ApiError.unauthorized('Invalid or expired sign-in session');
  }
  return {
    kind: 'google_pending',
    sub: payload.sub,
    email: payload.email,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    given_name: typeof payload.given_name === 'string' ? payload.given_name : undefined,
    family_name: typeof payload.family_name === 'string' ? payload.family_name : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
  };
}
export function verifyToken(token: string): AuthUser {
  return verifyTokenWithMeta(token).user;
}

interface SecurityRow {
  is_active: number;
  token_valid_after: string | null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(ApiError.unauthorized());
    return;
  }

  let decoded: { user: AuthUser; iat?: number };
  try {
    decoded = verifyTokenWithMeta(header.slice('Bearer '.length).trim());
  } catch {
    next(ApiError.unauthorized('Invalid or expired token'));
    return;
  }

  try {
    const rows = await query<SecurityRow>(
      `SELECT u.is_active, s.token_valid_after
       FROM users u
       LEFT JOIN user_security_state s ON s.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
      [decoded.user.id],
    );
    const userRow = rows[0];
    if (!userRow || Number(userRow.is_active) !== 1) {
      next(ApiError.unauthorized('Account is disabled or no longer exists'));
      return;
    }
    if (userRow.token_valid_after && decoded.iat !== undefined) {
      const validAfterSec = Math.floor(Date.parse(`${userRow.token_valid_after.replace(' ', 'T')}Z`) / 1000);
      if (!Number.isNaN(validAfterSec) && decoded.iat < validAfterSec) {
        next(ApiError.unauthorized('Session has expired; please log in again'));
        return;
      }
    }
    req.user = decoded.user;
    if (posthog) {
      // Bind the authenticated user to everything this request reports (events and
      // errors). Done here because the user is only known once the JWT is verified.
      posthog.withContext({ distinctId: String(decoded.user.id) }, () => next());
    } else {
      next();
    }
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(ApiError.forbidden());
      return;
    }
    next();
  };
}
