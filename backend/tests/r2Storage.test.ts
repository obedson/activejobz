import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

type StorageModule = typeof import('../src/utils/storage.js');

let server: http.Server;
let storage: StorageModule;

beforeAll(async () => {
  const store = new Map<string, { buffer: Buffer; contentType: string }>();

  server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
      const match = pathname.match(/^\/documents\/(.+)$/);
      if (!match) {
        res.statusCode = 404;
        res.end('<Error><Code>NoSuchKey</Code></Error>');
        return;
      }
      const key = decodeURIComponent(match[1]);

      if (req.method === 'PUT') {
        store.set(key, {
          buffer: Buffer.concat(chunks),
          contentType: req.headers['content-type'] ?? '',
        });
        res.statusCode = 200;
        res.end();
        return;
      }
      if (req.method === 'GET') {
        const entry = store.get(key);
        if (!entry) {
          res.statusCode = 404;
          res.end(
            '<Error><Code>NoSuchKey</Code><Message>The specified key does not exist.</Message></Error>',
          );
          return;
        }
        res.setHeader('content-type', entry.contentType);
        res.statusCode = 200;
        res.end(entry.buffer);
        return;
      }
      if (req.method === 'DELETE') {
        store.delete(key);
        res.statusCode = 204;
        res.end();
        return;
      }
      res.statusCode = 405;
      res.end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;

  process.env.STORAGE_DRIVER = 'r2';
  process.env.R2_ACCOUNT_ID = 'test-account';
  process.env.R2_ACCESS_KEY_ID = 'test-key';
  process.env.R2_SECRET_ACCESS_KEY = 'test-secret';
  process.env.R2_BUCKET = 'documents';
  process.env.R2_ENDPOINT = `http://127.0.0.1:${port}`;
  process.env.R2_REGION = 'auto';

  storage = await import('../src/utils/storage.js');
});

afterAll(() => {
  server.close();
});

describe('storage adapter (r2 driver)', () => {
  it('stores, reads and deletes an object', async () => {
    const payload = Buffer.from('%PDF-1.4\n% r2 payload');
    const key = await storage.putObject(payload, 'application/pdf', '.pdf', 5);
    expect(key).toMatch(/^documents\/5\/.+\.pdf$/);

    const roundTrip = await storage.getObject(key);
    expect(roundTrip.equals(payload)).toBe(true);

    await storage.deleteObject(key);
    let message = '';
    try {
      await storage.getObject(key);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe('File is no longer available');
  });
});