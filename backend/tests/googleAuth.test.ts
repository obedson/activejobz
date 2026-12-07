import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/db.js', () => ({
  query: async () => [],
  execute: async () => ({ affectedRows: 0 }),
  transaction: async (fn: (conn: unknown) => Promise<unknown>) =>
    fn({ execute: async () => ({ affectedRows: 0 }), query: async () => [] }),
  checkConnection: async () => undefined,
  closePool: async () => undefined,
}));

import { signPendingGoogleToken, verifyPendingGoogleToken } from '../src/middleware/auth.js';
import { createApp } from '../src/app.js';

describe('Google auth endpoints', () => {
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

  it('reports google as unconfigured when credentials are absent', async () => {
    const res = await fetch(`${baseUrl}/api/auth/google/config`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { configured: boolean; clientId: string | null };
    expect(body.configured).toBe(false);
    expect(body.clientId).toBeNull();
  });

  it('rejects an empty google credential with 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credential: '' }),
    });
    expect(res.status).toBe(400);
  });

  it('rejects an unknown role with 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credential: 'a.b.c', role: 'admin' }),
    });
    expect(res.status).toBe(400);
  });

  it('rejects a malformed pending token on finalize', async () => {
    const res = await fetch(`${baseUrl}/api/auth/google/finalize`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pendingToken: 'not-a-token', role: 'job_seeker' }),
    });
    expect(res.status).toBe(401);
  });

  it('round-trips a pending google payload', () => {
    const token = signPendingGoogleToken(
      { kind: 'google_pending', sub: 'google-sub-1', email: 'ada@example.com', given_name: 'Ada', family_name: 'Lovelace' },
      '10m',
    );
    const payload = verifyPendingGoogleToken(token);
    expect(payload.sub).toBe('google-sub-1');
    expect(payload.email).toBe('ada@example.com');
    expect(payload.given_name).toBe('Ada');
  });
});