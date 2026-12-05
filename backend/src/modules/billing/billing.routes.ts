import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  cancelMySubscription,
  getPlans,
  getSubscription,
  paystackWebhook,
  startCheckout,
  verifyPayment,
} from './billing.controller.js';
import { checkoutSchema, verifyPaymentSchema } from './billing.schemas.js';

const router = Router();

router.get('/plans', getPlans);
router.post('/paystack/webhook', paystackWebhook);

router.get('/subscription', authenticate, requireRole('job_seeker'), getSubscription);
router.post('/checkout', authenticate, requireRole('job_seeker'), validate(checkoutSchema), startCheckout);
router.post('/verify', authenticate, requireRole('job_seeker'), validate(verifyPaymentSchema), verifyPayment);
router.post('/cancel', authenticate, requireRole('job_seeker'), cancelMySubscription);

export default router;
