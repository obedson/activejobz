import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockQuery = vi.fn();
const mockExecute = vi.fn();
const mockConnExecute = vi.fn();

vi.mock('../src/config/db.js', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  execute: (...args: unknown[]) => mockExecute(...args),
  transaction: async (fn: (conn: { execute: typeof mockConnExecute; query: typeof mockQuery }) => Promise<unknown>) =>
    fn({ execute: mockConnExecute, query: mockQuery }),
  checkConnection: async () => undefined,
  closePool: async () => undefined,
}));

import { createApp } from '../src/app.js';
import { forgotPasswordSchema, resetPasswordSchema, verifyResetTokenSchema } from '../src/modules/auth/auth.schemas.js';
import { hashResetToken, hasPassword } from '../src/modules/auth/auth.service.js';

describe('Forgot & reset password', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const app = createApp();
    const server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
    closeServer = () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  afterAll(async () => {
    await closeServer();
  });

  beforeEach(() => {
    mockQuery.mockReset();
    mockExecute.mockReset();
    mockConnExecute.mockReset();
  });

  it('validates forgot/verify/reset password schemas', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'ada@example.com' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'bad' }).success).toBe(false);

    expect(verifyResetTokenSchema.safeParse({ token: 'a'.repeat(32) }).success).toBe(true);
    expect(verifyResetTokenSchema.safeParse({ token: 'short' }).success).toBe(false);

    expect(resetPasswordSchema.safeParse({ token: 'a'.repeat(32), newPassword: 'NewPassword1' }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ token: 'a'.repeat(32), newPassword: 'short' }).success).toBe(false);
  });

  it('returns uniform 200 without creating tokens when email does not exist', async () => {
    mockQuery.mockResolvedValueOnce([]);
    const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'missing@example.com' }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { message: string; devResetUrl?: string };
    expect(body.message).toContain('If an account');
    expect(body.devResetUrl).toBeUndefined();
    expect(mockConnExecute).not.toHaveBeenCalled();
  });

  it('creates a hashed reset token for an active user and never exposes devResetUrl outside development', async () => {
    mockQuery.mockResolvedValueOnce([
      { id: 42, email: 'ada@example.com', first_name: 'Ada', is_active: 1 },
    ]);
    mockConnExecute.mockResolvedValue([{ affectedRows: 1 }]);

    const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com' }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { message: string; devResetUrl?: string };
    expect(body.message).toContain('If an account');
    expect(body.devResetUrl).toBeUndefined();

    expect(mockConnExecute).toHaveBeenCalledTimes(2);
    expect(mockConnExecute.mock.calls[0][0]).toContain('UPDATE password_reset_tokens SET used_at');
    expect(mockConnExecute.mock.calls[1][0]).toContain('INSERT INTO password_reset_tokens');
    const insertedHash = (mockConnExecute.mock.calls[1][1] as unknown[])[1] as string;
    expect(insertedHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects an invalid or expired reset token on verify and reset', async () => {
    mockQuery.mockResolvedValue([]);

    const verifyRes = await fetch(`${baseUrl}/api/auth/reset-password/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: '0'.repeat(64) }),
    });
    expect(verifyRes.status).toBe(400);

    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: '0'.repeat(64), newPassword: 'NewPassword123' }),
    });
    expect(resetRes.status).toBe(400);
  });

  it('verifies a valid token and resets password, revoking old sessions', async () => {
    const rawToken = 'f'.repeat(64);
    const expectedHash = hashResetToken(rawToken);

    mockQuery.mockResolvedValueOnce([{ token_id: 9, user_id: 42, email: 'ada@example.com', is_active: 1 }]);
    const verifyRes = await fetch(`${baseUrl}/api/auth/reset-password/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: rawToken }),
    });
    expect(verifyRes.status).toBe(200);
    expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('FROM password_reset_tokens'), [expectedHash]);

    mockQuery.mockResolvedValueOnce([{ token_id: 9, user_id: 42, email: 'ada@example.com', is_active: 1 }]);
    mockConnExecute.mockResolvedValue([{ affectedRows: 1 }]);

    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: rawToken, newPassword: 'NewPassword123' }),
    });
    expect(resetRes.status).toBe(200);

    expect(mockConnExecute).toHaveBeenCalledTimes(4);
    const updateUserCall = mockConnExecute.mock.calls[2];
    expect(updateUserCall[0]).toBe('UPDATE users SET password_hash = ? WHERE id = ?');
    const newHash = (updateUserCall[1] as unknown[])[0] as string;
    expect(await bcrypt.compare('NewPassword123', newHash)).toBe(true);
    expect(mockConnExecute.mock.calls[3][0]).toContain('user_security_state');
  });

  it('allows password login when password_hash is present even on google-linked accounts', () => {
    expect(hasPassword({ password_hash: '$2a$12$abcdef', auth_provider: 'google' })).toBe(true);
    expect(hasPassword({ password_hash: null, auth_provider: 'google' })).toBe(false);
    expect(hasPassword({ password_hash: '!', auth_provider: 'local' })).toBe(false);
  });
});
