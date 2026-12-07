import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

type PresignModule = typeof import('../src/utils/presign.js');
type StorageModule = typeof import('../src/utils/storage.js');
type R2Module = typeof import('../src/utils/r2Storage.js');

let server: http.Server;
let presign: PresignModule;
let storage: StorageModule;
let r2: R2Module;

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
        res.setHeader('etag', '"test"');
        res.end();
        return;
      }
      if (req.method === 'HEAD') {
        const entry = store.get(key);
        if (!entry) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.statusCode = 200;
        res.setHeader('content-type', entry.contentType);
        res.setHeader('content-length', String(entry.buffer.length));
        res.end();
        return;
      }
      if (req.method === 'GET') {
        const entry = store.get(key);
        if (!entry) {
          res.statusCode = 404;
          res.end('<Error><Code>NoSuchKey</Code></Error>');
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
  process.env.MAX_UPLOAD_MB = '10';

  presign = await import('../src/utils/presign.js');
  storage = await import('../src/utils/storage.js');
  r2 = await import('../src/utils/r2Storage.js');
});

afterAll(() => {
  server.close();
});

describe('direct upload helpers', () => {
  it('presigns a scoped, expiring upload url', async () => {
    const { uploadUrl, key, expiresIn } = await presign.presignDocumentUpload(5, 'application/pdf', '.pdf');
    expect(key).toMatch(/^documents\/5\/.+\.pdf$/);
    expect(uploadUrl).toContain('/documents/5/');
    expect(uploadUrl).toContain('X-Amz-Signature');
    expect(expiresIn).toBeGreaterThan(0);
  });

  it('round-trips a signed PUT and reads the object head', async () => {
    const { uploadUrl, key } = await presign.presignDocumentUpload(9, 'image/png', '.png');
    const payload = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: payload,
    });
    expect(response.status).toBe(200);

    const head = await r2.headR2Object(key);
    expect(head.contentLength).toBe(payload.length);
    expect(head.contentType).toBe('image/png');
  });

  it('reports a missing object as no longer available', async () => {
    await expect(r2.headR2Object('documents/9/missing.png')).rejects.toThrow('File is no longer available');
  });

  it('only accepts keys owned by the user', () => {
    expect(storage.isOwnedDocumentKey('documents/5/1700000000000-1.pdf', 5)).toBe(true);
    expect(storage.isOwnedDocumentKey('documents/6/1700000000000-1.pdf', 5)).toBe(false);
    expect(storage.isOwnedDocumentKey('documents/5/nested/1700000000000-1.pdf', 5)).toBe(false);
    expect(storage.isOwnedDocumentKey('documents/5', 5)).toBe(false);
  });

  it('is enabled while the r2 driver is active', () => {
    expect(presign.isDirectUploadEnabled()).toBe(true);
  });
});