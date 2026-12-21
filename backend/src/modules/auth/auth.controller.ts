import type { Request, Response } from 'express';
import type { SafeUser } from './auth.service.js';
import { identifyUser, posthog } from '../../config/posthog.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  changePassword,
  getById,
  login,
  logout,
  register,
  requestPasswordReset,
  resetPassword,
  verifyPasswordResetToken,
} from './auth.service.js';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  VerifyResetTokenInput,
} from './auth.schemas.js';

export const registerController = asyncHandler(async (req: Request, res: Response) => {
  const result = await register(req.body as RegisterInput);
  identifyUser(result.user);
  posthog?.capture({
    distinctId: String(result.user.id),
    event: 'user_signed_up',
    properties: { method: 'email', role: result.user.role },
  });
  res.status(201).json({ user: result.user, token: result.token });
});

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const result = await login(req.body as LoginInput);
  identifyUser(result.user);
  posthog?.capture({
    distinctId: String(result.user.id),
    event: 'user_logged_in',
    properties: { method: 'email', role: result.user.role },
  });
  res.json({ user: result.user, token: result.token });
});

export const logoutController = asyncHandler(async (req: Request, res: Response) => {
  await logout(req.user!.id);
  res.json({ message: 'Logged out' });
});

export const meController = asyncHandler(async (req: Request, res: Response) => {
  const user = await getById(req.user!.id);
  res.json({ user });
});

export const changePasswordController = asyncHandler(async (req: Request, res: Response) => {
  const token = await changePassword(req.user!.id, req.body as ChangePasswordInput);
  res.json({ message: 'Password updated', token });
});

export const forgotPasswordController = asyncHandler(async (req: Request, res: Response) => {
  const result = await requestPasswordReset(req.body as ForgotPasswordInput);
  res.json(result);
});

export const verifyResetTokenController = asyncHandler(async (req: Request, res: Response) => {
  const { token } = req.body as VerifyResetTokenInput;
  const result = await verifyPasswordResetToken(token);
  res.json(result);
});

export const resetPasswordController = asyncHandler(async (req: Request, res: Response) => {
  const result = await resetPassword(req.body as ResetPasswordInput);
  res.json(result);
});

export type { SafeUser };
