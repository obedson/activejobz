import type { Request, Response } from 'express';
import { identifyUser, posthog } from '../../config/posthog.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type { GoogleFinalizeInput, GoogleAuthInput } from './auth.schemas.js';
import { finalizeGoogleAccount, googleConfig, signInWithGoogle } from './google.service.js';

export const googleConfigController = asyncHandler(async (_req: Request, res: Response) => {
  res.json(googleConfig());
});

export const googleAuthController = asyncHandler(async (req: Request, res: Response) => {
  const result = await signInWithGoogle(req.body as GoogleAuthInput);
  // A brand-new Google account has no users row yet (id 0); it is identified on finalize.
  if (!result.isNewAccount) {
    identifyUser(result.user);
    posthog?.capture({
      distinctId: String(result.user.id),
      event: 'user_logged_in',
      properties: { method: 'google', role: result.user.role },
    });
  }
  res.json(result);
});

export const googleFinalizeController = asyncHandler(async (req: Request, res: Response) => {
  const result = await finalizeGoogleAccount(req.body as GoogleFinalizeInput);
  identifyUser(result.user);
  posthog?.capture({
    distinctId: String(result.user.id),
    event: 'user_signed_up',
    properties: { method: 'google', role: result.user.role },
  });
  res.status(201).json(result);
});