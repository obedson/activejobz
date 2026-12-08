import path from 'node:path';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { resolveMimeType, verifyFileMagicBytes } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { deleteObject, getObject, isOwnedDocumentKey, putObject } from '../../utils/storage.js';
import { headR2Object } from '../../utils/r2Storage.js';
import { isDirectUploadEnabled, presignDocumentUpload } from '../../utils/presign.js';
import { idParamSchema } from '../profile/profile.schemas.js';
import type { UploadedFile } from './documents.service.js';
import {
  createDocument,
  deleteDocument,
  getDocumentForActor,
  listDocuments,
  setPrimaryCv,
} from './documents.service.js';

const KIND_VALUES = ['cv', 'cover_letter', 'certificate', 'portfolio', 'other'] as const;

const uploadSchema = z.object({
  kind: z.enum(KIND_VALUES).default('cv'),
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

const presignSchema = z.object({
  kind: z.enum(KIND_VALUES).default('cv'),
  fileName: z.string().min(1).max(255),
  contentType: z.string().max(255).optional().default(''),
  size: z.number().int().positive(),
});

const confirmSchema = z.object({
  key: z.string().min(1).max(512),
  kind: z.enum(KIND_VALUES).default('cv'),
  fileName: z.string().min(1).max(255),
  size: z.number().int().positive(),
  contentType: z.string().max(255).optional().default(''),
});

function maxUploadBytes(): number {
  return env.upload.maxMb * 1024 * 1024;
}

function resolveSupportedUpload(fileName: string, contentType: string): string {
  const resolved = resolveMimeType(contentType, fileName);
  if (!resolved) {
    throw ApiError.badRequest('Unsupported file type or extension. Use PDF, DOC, DOCX, PNG or JPG.');
  }
  return resolved;
}

export const presign = asyncHandler(async (req: Request, res: Response) => {
  const { kind, fileName, contentType, size } = presignSchema.parse(req.body);
  const resolvedContentType = resolveSupportedUpload(fileName, contentType);
  if (size > maxUploadBytes()) {
    throw ApiError.badRequest('File exceeds the maximum allowed size');
  }
  if (!isDirectUploadEnabled()) {
    throw ApiError.badRequest('Direct upload is not configured');
  }
  const extension = path.extname(fileName).toLowerCase();
  const { uploadUrl, key, expiresIn } = await presignDocumentUpload(owner(req), resolvedContentType, extension);
  res.json({ uploadUrl, key, contentType: resolvedContentType, expiresIn });
});

export const confirmDocument = asyncHandler(async (req: Request, res: Response) => {
  const { key, kind, fileName, size, contentType } = confirmSchema.parse(req.body);
  const userId = owner(req);
  if (!isOwnedDocumentKey(key, userId)) {
    throw ApiError.badRequest('Invalid document key');
  }
  const resolvedContentType = resolveSupportedUpload(fileName, contentType);
  if (size > maxUploadBytes()) {
    throw ApiError.badRequest('File exceeds the maximum allowed size');
  }
  let contentLength = 0;
  try {
    contentLength = (await headR2Object(key)).contentLength;
  } catch (error) {
    throw ApiError.badRequest('Upload session expired or file missing. Please try again.');
  }
  if (contentLength !== size) {
    throw ApiError.badRequest('Uploaded file does not match the declared size');
  }
  const document = await createDocument(
    userId,
    { originalname: fileName, size, mimetype: resolvedContentType, key },
    kind,
  );
  res.status(201).json({ document });
});
