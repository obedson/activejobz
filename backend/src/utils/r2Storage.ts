import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

let client: S3Client | null = null;

function endpoint(): string {
  if (env.storage.r2.endpoint) return env.storage.r2.endpoint.replace(/\/+$/, '');
  return `https://${env.storage.r2.accountId}.r2.cloudflarestorage.com`;
}

function bucket(): string {
  return env.storage.r2.bucket;
}

function getClient(): S3Client {
  if (!client) {
    client = new S3Client({
      region: env.storage.r2.region || 'auto',
      endpoint: endpoint(),
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.storage.r2.accessKeyId,
        secretAccessKey: env.storage.r2.secretAccessKey,
      },
    });
  }
  return client;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function getR2S3Client(): S3Client {
  return getClient();
}

export async function headR2Object(key: string): Promise<{ contentLength: number; contentType: string | undefined }> {
  try {
    const output = await getClient().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { contentLength: output.ContentLength ?? 0, contentType: output.ContentType };
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404) {
      throw ApiError.notFound('File is no longer available');
    }
    throw new ApiError(502, `Storage head failed: ${errorMessage(error)}`);
  }
}

export async function uploadR2Object(key: string, buffer: Buffer, contentType: string): Promise<void> {
  try {
    await getClient().send(
      new PutObjectCommand({ Bucket: bucket(), Key: key, Body: buffer, ContentType: contentType }),
    );
  } catch (error) {
    throw new ApiError(502, `Storage upload failed: ${errorMessage(error)}`);
  }
}

export async function downloadR2Object(key: string): Promise<Buffer> {
  try {
    const output = await getClient().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    const bytes = await output.Body?.transformToByteArray();
    return bytes ? Buffer.from(bytes) : Buffer.alloc(0);
  } catch (error) {
    const name = (error as { name?: string }).name;
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (name === 'NoSuchKey' || status === 404) {
      throw ApiError.notFound('File is no longer available');
    }
    throw new ApiError(502, `Storage download failed: ${errorMessage(error)}`);
  }
}

export async function deleteR2Object(key: string): Promise<void> {
  try {
    await getClient().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
  } catch (error) {
    throw new ApiError(502, `Storage delete failed: ${errorMessage(error)}`);
  }
}
