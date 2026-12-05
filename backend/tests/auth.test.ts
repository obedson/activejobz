import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { changePasswordSchema, loginSchema, registerSchema } from '../src/modules/auth/auth.schemas.js';
import { signToken, verifyToken } from '../src/middleware/auth.js';

describe('registerSchema', () => {
  const base = {
    email: 'ada@example.com',
    password: 'Password123',
    role: 'job_seeker',
    firstName: 'Ada',
    lastName: 'Lovelace',
  };

  it('accepts a valid seeker payload', () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
  });

  it('accepts a valid employer payload with company name', () => {
    expect(registerSchema.safeParse({ ...base, role: 'employer', companyName: 'Acme' }).success).toBe(true);
  });

  it('rejects an unknown role', () => {
    expect(registerSchema.safeParse({ ...base, role: 'admin' }).success).toBe(false);
  });

  it('rejects a short password and a malformed email', () => {
    expect(registerSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, email: 'nope' }).success).toBe(false);
  });

  it('rejects a missing first name', () => {
    expect(registerSchema.safeParse({ ...base, firstName: '' }).success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('requires a non-empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
});

describe('changePasswordSchema', () => {
  it('enforces the password policy on the new password only', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: 'old-pass', newPassword: 'NewPassword1' }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'short' }).success).toBe(false);
  });
});

describe('jwt', () => {
  it('round-trips a user through sign/verify', () => {
    const token = signToken({ id: 7, email: 'ada@example.com', role: 'job_seeker' });
    expect(verifyToken(token)).toEqual({ id: 7, email: 'ada@example.com', role: 'job_seeker' });
  });

  it('rejects a tampered token', () => {
    const token = signToken({ id: 7, email: 'ada@example.com', role: 'job_seeker' });
    expect(() => verifyToken(`${token}x`)).toThrow();
  });

  it('rejects a token signed with a different secret', () => {
    const foreignToken = jwt.sign({ id: 7, email: 'ada@example.com', role: 'employer' }, 'other-secret');
    expect(() => verifyToken(foreignToken)).toThrow();
  });

  it('rejects a token with an invalid role', () => {
    const badRoleToken = jwt.sign({ id: 7, email: 'ada@example.com', role: 'admin' }, 'dev-secret-change-me');
    expect(() => verifyToken(badRoleToken)).toThrow();
  });
});
