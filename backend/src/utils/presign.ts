import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';
import { getR2S3Client } from './r2Storage.js';
import { buildDocumentKey } from './storage.js';

export const PRESIGN_TTL_SECONDS = 300;

export function isDirectUploadEnabled(): boolean {
  return env.storage.driver === 'r2';
}

export async function presignDocumentUpload(
  ownerId: number,
  contentType: string,
  extension: string,
): Promise<{ uploadUrl: string; key: string; expiresIn: number }> {
  if (!isDirectUploadEnabled()) {
    throw ApiError.badRequest('Direct upload is not configured');
  }
  const key = buildDocumentKey(ownerId, extension);
  const uploadUrl = await getSignedUrl(
    getR2S3Client(),
    new PutObjectCommand({
      Bucket: env.storage.r2.bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: PRESIGN_TTL_SECONDS },
  );
  return { uploadUrl, key, expiresIn: PRESIGN_TTL_SECONDS };
}
