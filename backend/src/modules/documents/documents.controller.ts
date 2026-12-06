import path from 'node:path';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { verifyFileMagicBytes } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { deleteObject, getObject, putObject } from '../../utils/storage.js';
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
  const { kind } = uploadSchema.parse(req.body);
  let key: string | null = null;
  try {
    if (!verifyFileMagicBytes(req.file.buffer, req.file.mimetype)) {
      throw ApiError.badRequest('File content does not match the declared file type');
    }
    const extension = path.extname(req.file.originalname).toLowerCase();
    key = await putObject(req.file.buffer, req.file.mimetype, extension, owner(req));
    const document = await createDocument(
      owner(req),
      {
        originalname: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype,
        key,
      },
      kind,
    );
    res.status(201).json({ document });
  } catch (error) {
    if (key) {
      await deleteObject(key).catch(() => {
        // Ignore cleanup failure when rejecting an invalid upload.
      });
    }
    throw error;
  }
});

export const download = asyncHandler(async (req: Request, res: Response) => {
  const document = await getDocumentForActor(req.user!, Number(req.params.id));
  const buffer = await getObject(String(document.file_path));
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