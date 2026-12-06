import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

const FETCH_TIMEOUT_MS = 30_000;

function storageBase(): string {
  return env.storage.url.replace(/\/+$/, '');
}

function bucket(): string {
  return env.storage.bucket;
}

function objectPath(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function authHeaders(contentType?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${env.storage.serviceRoleKey}`,
    apikey: env.storage.serviceRoleKey,
  };
  if (contentType) headers['Content-Type'] = contentType;
  return headers;
}

async function throwStorageError(response: Response, action: string): Promise<never> {
  const body = await response.text().catch(() => '');
  const detail = body ? ` :: ${body.slice(0, 200)}` : '';
  throw new ApiError(502, `Storage ${action} failed (${response.status})${detail}`);
}

export async function uploadSupabaseObject(key: string, buffer: Buffer, contentType: string): Promise<void> {
  const response = await fetch(
    `${storageBase()}/storage/v1/object/${encodeURIComponent(bucket())}/${objectPath(key)}`,
    {
      method: 'POST',
      headers: { ...authHeaders(contentType), 'x-upsert': 'true' },
      body: new Uint8Array(buffer),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    },
  );
  if (!response.ok) await throwStorageError(response, 'upload');
}

export async function downloadSupabaseObject(key: string): Promise<Buffer> {
  const response = await fetch(
    `${storageBase()}/storage/v1/object/authenticated/${encodeURIComponent(bucket())}/${objectPath(key)}`,
    {
      headers: authHeaders(),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    if (response.status === 400 || response.status === 404) {
      throw ApiError.notFound('File is no longer available');
    }
    await throwStorageError(response, 'download');
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function deleteSupabaseObject(key: string): Promise<void> {
  const response = await fetch(
    `${storageBase()}/storage/v1/object/${encodeURIComponent(bucket())}/${objectPath(key)}`,
    {
      method: 'DELETE',
      headers: authHeaders(),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    },
  );
  if (!response.ok && response.status !== 400 && response.status !== 404) {
    await throwStorageError(response, 'delete');
  }
}