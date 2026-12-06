import fs from 'node:fs';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { verifyFileMagicBytes } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { readStoredFile } from '../../utils/storage.js';
import { idParamSchema } from '../profile/profile.schemas.js';
import type { UploadedFile } from './documents.service.js';
import {
  createDocument,
  deleteDocument,
  getDocumentForActor,
  listDocuments,
  setPrimaryCv,
} from './documents.service.js';

const uploadSchema = z.object({
  kind: z.enum(['cv', 'cover_letter', 'certificate', 'portfolio', 'other']).default('cv'),
});

const owner = (req: Request): number => req.user!.id;

function sanitizeDownloadName(name: string): string {
  const cleaned = name.replace(/[\r\n"\\]/g, '').replace(/[^\x20-\x7E]/g, '_').trim();
  return cleaned || 'document';
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json({ documents: await listDocuments(owner(req)) });
});

export const upload = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw ApiError.badRequest('A file is required');
  }
  const uploadedPath = req.file.path;
  try {
    const { kind } = uploadSchema.parse(req.body);
    if (!verifyFileMagicBytes(uploadedPath, req.file.mimetype)) {
      throw ApiError.badRequest('File content does not match the declared file type');
    }
    const document = await createDocument(owner(req), req.file as UploadedFile, kind);
    res.status(201).json({ document });
  } catch (error) {
    if (uploadedPath && fs.existsSync(uploadedPath)) {
      try {
        fs.unlinkSync(uploadedPath);
      } catch {
        // Ignore cleanup failure when rejecting an invalid upload.
      }
    }
    throw error;
  }
});

export const download = asyncHandler(async (req: Request, res: Response) => {
  const document = await getDocumentForActor(req.user!, Number(req.params.id));
  const buffer = readStoredFile(String(document.file_path));
  res.setHeader('Content-Type', String(document.mime_type));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${sanitizeDownloadName(String(document.file_name))}"`,
  );
  res.send(buffer);
});

export const markPrimary = asyncHandler(async (req: Request, res: Response) => {
  const document = await setPrimaryCv(owner(req), Number(req.params.id));
  res.json({ document });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  await deleteDocument(owner(req), Number(req.params.id));
  res.status(204).end();
});

export { validate, idParamSchema };
