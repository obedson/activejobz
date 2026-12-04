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

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadRoot),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).slice(0, 12);
    const unique = `${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}`;
    callback(null, `${unique}${extension}`);
  },
});

export const uploadDir = uploadRoot;

export const upload = multer({
  storage,
  limits: { fileSize: env.upload.maxMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      callback(ApiError.badRequest('Unsupported file type. Use PDF, DOC, DOCX, PNG or JPG.'));
      return;
    }
    callback(null, true);
  },
});