import type { Request, Response } from 'express';
import { posthog } from '../../config/posthog.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type { CheckoutInput, VerifyPaymentInput } from './billing.schemas.js';
import {
  cancelSubscription,
  getUserSubscription,
  handlePaystackWebhook,
  initializeCheckout,
  listPlans,
  verifyCheckout,
} from './billing.service.js';

export const getPlans = asyncHandler(async (_req: Request, res: Response) => {
  const plans = await listPlans();
  res.json({ plans });
});

export const getSubscription = asyncHandler(async (req: Request, res: Response) => {
  const subscription = await getUserSubscription(req.user!.id);
  res.json({ subscription });
});

export const startCheckout = asyncHandler(async (req: Request, res: Response) => {
  const result = await initializeCheckout(
    { id: req.user!.id, email: req.user!.email },
    req.body as CheckoutInput,
  );
  posthog?.capture({ event: 'checkout_started', properties: { plan_slug: result.planSlug } });
  res.status(201).json(result);
});

export const verifyPayment = asyncHandler(async (req: Request, res: Response) => {
  const { reference } = req.body as VerifyPaymentInput;
  const subscription = await verifyCheckout(req.user!.id, reference);
  res.json({ subscription });
});

export const cancelMySubscription = asyncHandler(async (req: Request, res: Response) => {
  const subscription = await cancelSubscription(req.user!.id);
  posthog?.capture({ event: 'subscription_cancelled' });
  res.json({ subscription });
});

export const paystackWebhook = asyncHandler(async (req: Request, res: Response) => {
  const rawBody = req.body instanceof Buffer ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
  if (!rawBody.length) {
    throw ApiError.badRequest('Empty webhook payload');
  }
  const signature = req.header('x-paystack-signature') ?? undefined;
  const result = await handlePaystackWebhook(rawBody, signature);
  res.json(result);
});
