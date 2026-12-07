import { z } from 'zod';

const emailField = z.string().trim().min(3).max(255).email();
const passwordField = z.string().min(8).max(100);

export const registerSchema = z.object({
  email: emailField,
  password: passwordField,
  role: z.enum(['job_seeker', 'employer']),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(32).optional(),
  companyName: z.string().trim().min(1).max(200).optional(),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1).max(100),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: passwordField,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const googleAuthSchema = z.object({
  credential: z.string().min(1).max(20000),
  role: z.enum(['job_seeker', 'employer']).optional(),
});

export const googleFinalizeSchema = z.object({
  pendingToken: z.string().min(1).max(4000),
  role: z.enum(['job_seeker', 'employer']),
  companyName: z.string().trim().min(1).max(200).optional(),
});

export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
export type GoogleFinalizeInput = z.infer<typeof googleFinalizeSchema>;