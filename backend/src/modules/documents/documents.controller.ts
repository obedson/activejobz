import type { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { validate } from '../../middleware/validate.js';
import { idParamSchema } from '../profile/profile.schemas.js';
import type { UploadedFile } from './documents.service.js';
import {
  createDocument,
  deleteDocument,
  getDocument,
  listDocuments,
  setPrimaryCv,
} from './documents.service.js';
import { readStoredFile } from '../../utils/storage.js';

const uploadSchema = z.object({
  kind: z.enum(['cv', 'cover_letter', 'portfolio', 'other']).default('cv'),
});

const owner = (req: Request): number => req.user!.id;

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json({ documents: await listDocuments(owner(req)) });
});

export const upload = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw ApiError.badRequest('A file is required');
  }
  const { kind } = uploadSchema.parse(req.body);
  const document = await createDocument(owner(req), req.file as UploadedFile, kind);
  res.status(201).json({ document });
});

export const download = asyncHandler(async (req: Request, res: Response) => {
  const document = await getDocument(owner(req), Number(req.params.id));
  const buffer = readStoredFile(String(document.file_path));
  res.setHeader('Content-Type', String(document.mime_type));
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${String(document.file_name).replace(/"/g, '')}"`,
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