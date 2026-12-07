import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';
import { deleteR2Object, downloadR2Object, uploadR2Object } from './r2Storage.js';
import {
  deleteSupabaseObject,
  downloadSupabaseObject,
  uploadSupabaseObject,
} from './supabaseStorage.js';

export const uploadDir = path.resolve(process.cwd(), env.upload.dir);

export function isRemoteStorage(): boolean {
  return env.storage.driver !== 'local';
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

export function buildDocumentKey(ownerId: number, extension: string): string {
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
  const key = buildDocumentKey(ownerId, extension);
  if (env.storage.driver === 'supabase') {
    await uploadSupabaseObject(key, buffer, mimeType);
    return key;
  }
  if (env.storage.driver === 'r2') {
    await uploadR2Object(key, buffer, mimeType);
    return key;
  }
  fs.mkdirSync(uploadDir, { recursive: true });
  fs.writeFileSync(localPath(key), buffer);
  return key;
}

export async function getObject(key: string): Promise<Buffer> {
  if (!key) throw ApiError.notFound('File is no longer available');
  if (env.storage.driver === 'supabase') {
    return downloadSupabaseObject(key);
  }
  if (env.storage.driver === 'r2') {
    return downloadR2Object(key);
  }
  const full = localPath(key);
  if (!fs.existsSync(full)) {
    throw ApiError.notFound('File is no longer available');
  }
  return fs.readFileSync(full);
}

export async function deleteObject(key: string): Promise<void> {
  if (!key) return;
  if (env.storage.driver === 'supabase') {
    await deleteSupabaseObject(key);
    return;
  }
  if (env.storage.driver === 'r2') {
    await deleteR2Object(key);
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

export function isOwnedDocumentKey(key: string, ownerId: number): boolean {
  const prefix = "documents/" + ownerId.toString() + "/";
  if (!key.startsWith(prefix)) return false;
  const name = key.slice(prefix.length);
  return name.length > 0 && !name.includes("/");
}
