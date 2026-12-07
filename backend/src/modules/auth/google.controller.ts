import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import type { GoogleFinalizeInput, GoogleAuthInput } from './auth.schemas.js';
import { finalizeGoogleAccount, googleConfig, signInWithGoogle } from './google.service.js';

export const googleConfigController = asyncHandler(async (_req: Request, res: Response) => {
  res.json(googleConfig());
});

export const googleAuthController = asyncHandler(async (req: Request, res: Response) => {
  const result = await signInWithGoogle(req.body as GoogleAuthInput);
  res.json(result);
});

export const googleFinalizeController = asyncHandler(async (req: Request, res: Response) => {
  try {
    const result = await finalizeGoogleAccount(req.body as GoogleFinalizeInput);
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.unauthorized('This Google sign-in session has expired. Please sign in again.');
  }
});