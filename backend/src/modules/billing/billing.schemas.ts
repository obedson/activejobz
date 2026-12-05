import { z } from 'zod';
import { optionalSafeUrl } from '../../utils/sql.js';

export const checkoutSchema = z.object({
  planSlug: z.enum(['pro', 'premium']),
  callbackUrl: optionalSafeUrl,
});

export const verifyPaymentSchema = z.object({
  reference: z.string().trim().min(4).max(150),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
