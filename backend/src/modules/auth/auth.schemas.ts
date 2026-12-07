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

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const verifyResetTokenSchema = z.object({
  token: z.string().trim().min(10).max(512),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10).max(512),
  newPassword: passwordField,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetTokenInput = z.infer<typeof verifyResetTokenSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const googleAuthSchema = z
  .object({
    credential: z.string().min(1).max(20000).optional(),
    code: z.string().min(1).max(4000).optional(),
    role: z.enum(['job_seeker', 'employer']).optional(),
  })
  .refine((data) => Boolean(data.credential || data.code), {
    message: 'Google credential or authorization code is required',
  });

export const googleFinalizeSchema = z.object({
  pendingToken: z.string().min(1).max(4000),
  role: z.enum(['job_seeker', 'employer']),
  companyName: z.string().trim().min(1).max(200).optional(),
});

export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
export type GoogleFinalizeInput = z.infer<typeof googleFinalizeSchema>;
