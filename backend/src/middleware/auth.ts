import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export type Role = 'job_seeker' | 'employer';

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
  const options = { expiresIn: env.jwt.expiresIn } as jwt.SignOptions;
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, env.jwt.secret, options);
}

export function verifyToken(token: string): AuthUser {
  const payload = jwt.verify(token, env.jwt.secret) as jwt.JwtPayload;
  const id = Number(payload.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw ApiError.unauthorized('Invalid token payload');
  }
  return {
    id,
    email: String(payload.email ?? ''),
    role: payload.role as Role,
  };
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(ApiError.unauthorized());
    return;
  }
  try {
    req.user = verifyToken(header.slice('Bearer '.length));
    next();
  } catch {
    next(ApiError.unauthorized('Invalid or expired token'));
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