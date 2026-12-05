import fs from 'node:fs';
import path from 'node:path';
import { uploadDir } from '../middleware/upload.js';
import { ApiError } from './ApiError.js';

export function resolveStoredFile(filePath: string): string {
  const baseName = path.basename(filePath);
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

export function readStoredFile(filePath: string): Buffer {
  const full = resolveStoredFile(filePath);
  if (!fs.existsSync(full)) {
    throw ApiError.notFound('File is no longer available');
  }
  return fs.readFileSync(full);
}

export function deleteStoredFile(filePath: string): void {
  const full = resolveStoredFile(filePath);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

export function writeGeneratedFile(buffer: Buffer, extension: string): string {
  const unique = `${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}`;
  const fileName = `${unique}${extension}`;
  fs.writeFileSync(path.join(uploadDir, fileName), buffer);
  return fileName;
}
