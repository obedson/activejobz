import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const EXTENSION_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const GENERIC_UPLOAD_MIME = new Set([
  '',
  'application/octet-stream',
  'binary/octet-stream',
]);

/**
 * Resolves a browser-supplied MIME type and filename to a canonical allowed MIME type.
 * Mobile browsers and Android file providers often report "" or "application/octet-stream"
 * for .docx/.pdf files; magic bytes are still verified separately for multipart uploads.
 */
export function resolveMimeType(mimeType: string, originalName: string): string | null {
  const normalized = mimeType.trim().toLowerCase().split(';')[0] ?? '';
  const extension = path.extname(originalName).toLowerCase();
  const canonical = EXTENSION_TO_MIME[extension];
  if (!canonical) return null;

  if (normalized === canonical || GENERIC_UPLOAD_MIME.has(normalized)) {
    return canonical;
  }
  if ((extension === '.jpg' || extension === '.jpeg') && normalized === 'image/jpg') {
    return 'image/jpeg';
  }
  if (
    extension === '.docx' &&
    (normalized === 'application/zip' || normalized === 'application/x-zip-compressed')
  ) {
    return canonical;
  }
  return null;
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.upload.maxMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const resolved = resolveMimeType(file.mimetype, file.originalname);
    if (!resolved) {
      callback(ApiError.badRequest('Unsupported file type or extension. Use PDF, DOC, DOCX, PNG or JPG.'));
      return;
    }
    file.mimetype = resolved;
    callback(null, true);
  },
});

export function verifyFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;

  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  if (mimeType === 'application/msword') {
    return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  }
  if (mimeType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
}

export function isSupportedFile(mimeType: string, originalName: string): boolean {
  return resolveMimeType(mimeType, originalName) !== null;
}
