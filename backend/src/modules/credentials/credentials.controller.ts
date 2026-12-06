import type { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { verifyCredentialUrl } from '../../utils/credentialVerifier.js';

const verifySchema = z.object({
  url: z.string().trim().url().max(500),
});

export const verifyCredential = asyncHandler(async (req: Request, res: Response) => {
  const { url } = verifySchema.parse(req.body);
  const credential = await verifyCredentialUrl(url);
  if (!credential) {
    throw new ApiError(
      422,
      'Could not verify this credential link. Use a public Credly badge or Coursera/Udemy certificate URL.',
    );
  }
  res.json({ credential });
});
