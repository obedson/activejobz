import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';
import {
  deleteSupabaseObject,
  downloadSupabaseObject,
  uploadSupabaseObject,
} from './supabaseStorage.js';

export const uploadDir = path.resolve(process.cwd(), env.upload.dir);

export function isRemoteStorage(): boolean {
  return env.storage.driver === 'supabase';
}

function localPath(key: string): string {
  const baseName = path.basename(key);
  if (!baseName || baseName === '.' || baseName === '..') {
    throw ApiError.badRequest('Invalid file path');
  }
  const full = path.resolve(uploadDir, baseName);
  const rootWithSep = uploadDir.endsWith(path.sep) ? uploadDir : `${uploadDir}${path.sep}`;
  if (!full.startsWith(rootWithSep)) {
    throw ApiError.badRequest('Invalid file path');
  }
  return full;
}

function buildKey(ownerId: number, extension: string): string {
  const unique = `${Date.now()}-${Math.round(Math.random() * 1_000_000)}`;
  const suffix = `${unique}${extension}`;
  return isRemoteStorage() ? `documents/${ownerId}/${suffix}` : suffix;
}

export async function putObject(
  buffer: Buffer,
  mimeType: string,
  extension: string,
  ownerId: number,
): Promise<string> {
  const key = buildKey(ownerId, extension);
  if (isRemoteStorage()) {
    await uploadSupabaseObject(key, buffer, mimeType);
    return key;
  }
  fs.mkdirSync(uploadDir, { recursive: true });
  fs.writeFileSync(localPath(key), buffer);
  return key;
}

export async function getObject(key: string): Promise<Buffer> {
  if (!key) throw ApiError.notFound('File is no longer available');
  if (isRemoteStorage()) {
    return downloadSupabaseObject(key);
  }
  const full = localPath(key);
  if (!fs.existsSync(full)) {
    throw ApiError.notFound('File is no longer available');
  }
  return fs.readFileSync(full);
}

export async function deleteObject(key: string): Promise<void> {
  if (!key) return;
  if (isRemoteStorage()) {
    await deleteSupabaseObject(key);
    return;
  }
  const full = localPath(key);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

export async function writeGeneratedFile(
  buffer: Buffer,
  extension: string,
  ownerId: number,
): Promise<string> {
  return putObject(buffer, 'application/pdf', extension, ownerId);
}