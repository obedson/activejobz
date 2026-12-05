import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const uploadRoot = path.resolve(process.cwd(), env.upload.dir);
fs.mkdirSync(uploadRoot, { recursive: true });

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
]);

const ALLOWED_EXTENSIONS = new Map<string, Set<string>>([
  ['application/pdf', new Set(['.pdf'])],
  ['application/msword', new Set(['.doc'])],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', new Set(['.docx'])],
  ['image/png', new Set(['.png'])],
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadRoot),
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ALLOWED_EXTENSIONS.get(file.mimetype);
    const safeExt = allowed && allowed.has(ext) ? ext : '';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}`;
    callback(null, `${unique}${safeExt}`);
  },
});

export const uploadDir = uploadRoot;

export const upload = multer({
  storage,
  limits: { fileSize: env.upload.maxMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ALLOWED_EXTENSIONS.get(file.mimetype);
    if (!ALLOWED_MIME.has(file.mimetype) || !allowedExts || !allowedExts.has(ext)) {
      callback(ApiError.badRequest('Unsupported file type or extension. Use PDF, DOC, DOCX, PNG or JPG.'));
      return;
    }
    callback(null, true);
  },
});

export function verifyFileMagicBytes(filePath: string, mimeType: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, buf, 0, 8, 0);
    if (bytesRead < 4) return false;

    if (mimeType === 'application/pdf') {
      return buf.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
    }
    if (mimeType === 'application/msword') {
      return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
    }
    if (mimeType === 'image/png') {
      return (
        bytesRead >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    }
    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}
