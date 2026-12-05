import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { signToken } from '../src/middleware/auth.js';

const mockQuery = vi.fn();
const mockExecute = vi.fn();
const mockTransaction = vi.fn();

vi.mock('../src/config/db.js', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  execute: (...args: unknown[]) => mockExecute(...args),
  transaction: (...args: unknown[]) => mockTransaction(...args),
  checkConnection: vi.fn().mockResolvedValue(undefined),
  closePool: vi.fn().mockResolvedValue(undefined),
}));

describe('Express API routes & RBAC integration', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;
  const seekerToken = signToken({ id: 10, email: 'seeker@example.com', role: 'job_seeker' });
  const employerToken = signToken({ id: 20, email: 'employer@example.com', role: 'employer' });

  beforeAll(async () => {
    const { createApp } = await import('../src/app.js');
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
    mockTransaction.mockReset();
    // Default authenticate() user check -> active user
    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM users u') && sql.includes('user_security_state')) {
        return [{ is_active: 1, token_valid_after: null }];
      }
      return [];
    });
  });

  it('serves /api/health with security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe('ok');
  });

  it('blocks unauthenticated requests and enforces role boundaries', async () => {
    const unauth = await fetch(`${baseUrl}/api/profile`);
    expect(unauth.status).toBe(401);

    const seekerToEmployer = await fetch(`${baseUrl}/api/employer/dashboard`, {
      headers: { Authorization: `Bearer ${seekerToken}` },
    });
    expect(seekerToEmployer.status).toBe(403);

    const employerToSeeker = await fetch(`${baseUrl}/api/interests`, {
      headers: { Authorization: `Bearer ${employerToken}` },
    });
    expect(employerToSeeker.status).toBe(403);

    const employerToTrackers = await fetch(`${baseUrl}/api/trackers`, {
      headers: { Authorization: `Bearer ${employerToken}` },
    });
    expect(employerToTrackers.status).toBe(403);
  });

  it('returns 503 for /api/ai/jobs/:id/analyze when LLM is unconfigured', async () => {
    const { env } = await import('../src/config/env.js');
    const prevKey = env.llm.apiKey;
    const prevModel = env.llm.model;
    env.llm.apiKey = '';
    env.llm.model = '';
    try {
      const res = await fetch(`${baseUrl}/api/ai/jobs/1/analyze`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      expect(res.status).toBe(503);
    } finally {
      env.llm.apiKey = prevKey;
      env.llm.model = prevModel;
    }
  });

  it('validates partial PATCH on /api/profile/skills/:id and rejects empty PATCH', async () => {
    const emptyPatch = await fetch(`${baseUrl}/api/profile/skills/5`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${seekerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    expect(emptyPatch.status).toBe(400);

    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM users u') && sql.includes('user_security_state')) {
        return [{ is_active: 1, token_valid_after: null }];
      }
      if (sql.includes('FROM skills WHERE id = ? AND user_id = ?')) {
        return [{ id: 5, user_id: 10, name: 'TypeScript', level: 'expert' }];
      }
      return [];
    });
    mockExecute.mockResolvedValue({ affectedRows: 1 });

    const validPatch = await fetch(`${baseUrl}/api/profile/skills/5`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${seekerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ level: 'expert' }),
    });
    expect(validPatch.status).toBe(200);
    expect(mockExecute).toHaveBeenCalledWith(
      'UPDATE skills SET level = ? WHERE id = ? AND user_id = ?',
      ['expert', 5, 10],
    );
  });

  it('allows partial PATCH status="closed" on /api/employer/jobs/:id without wiping salaryCurrency', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM users u') && sql.includes('user_security_state')) {
        return [{ is_active: 1, token_valid_after: null }];
      }
      if (sql.includes('SELECT company_name, is_published FROM employer_profiles')) {
        return [{ company_name: 'Acme', is_published: 1 }];
      }
      if (sql.includes('FROM job_listings j JOIN employer_profiles')) {
        return [
          {
            id: 9,
            employer_id: 20,
            title: 'Engineer',
            status: 'published',
            salary_min: 1000,
            salary_max: 2000,
            salary_currency: 'USD',
            published_at: '2026-12-01 00:00:00',
          },
        ];
      }
      return [];
    });
    mockExecute.mockResolvedValue({ affectedRows: 1 });

    const res = await fetch(`${baseUrl}/api/employer/jobs/9`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${employerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'closed' }),
    });
    expect(res.status).toBe(200);
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE job_listings SET status = ?'),
      ['closed', 9, 20],
    );
  });

  it('rejects /api/sync/run without valid CRON_SECRET', async () => {
    const res = await fetch(`${baseUrl}/api/sync/run`, {
      method: 'POST',
      headers: { 'X-Cron-Secret': 'wrong-secret' },
    });
    expect([401, 503]).toContain(res.status);
  });

  it('rejects /api/billing/paystack/webhook with invalid signature', async () => {
    const payload = JSON.stringify({ event: 'charge.success' });
    const sig = crypto.createHmac('sha512', 'wrong').update(payload).digest('hex');
    const res = await fetch(`${baseUrl}/api/billing/paystack/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-paystack-signature': sig,
      },
      body: payload,
    });
    expect(res.status).toBe(401);
  });
});
