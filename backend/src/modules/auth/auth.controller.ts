import type { Request, Response } from 'express';
import type { SafeUser } from './auth.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { changePassword, getById, login, logout, register } from './auth.service.js';
import type { ChangePasswordInput, LoginInput, RegisterInput } from './auth.schemas.js';

export const registerController = asyncHandler(async (req: Request, res: Response) => {
  const result = await register(req.body as RegisterInput);
  res.status(201).json({ user: result.user, token: result.token });
});

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const result = await login(req.body as LoginInput);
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

export type { SafeUser };
