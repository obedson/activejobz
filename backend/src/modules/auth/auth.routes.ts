import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  changePasswordController,
  forgotPasswordController,
  loginController,
  logoutController,
  meController,
  registerController,
  resetPasswordController,
  verifyResetTokenController,
} from './auth.controller.js';
import { googleAuthController, googleConfigController, googleFinalizeController } from './google.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  googleAuthSchema,
  googleFinalizeSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyResetTokenSchema,
} from './auth.schemas.js';

const router = Router();
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'auth' });
const forgotPasswordLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: 'forgot-password' });
const googleLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'google-auth' });

router.post('/register', authLimiter, validate(registerSchema), registerController);
router.post('/login', authLimiter, validate(loginSchema), loginController);
router.post('/logout', authenticate, logoutController);
router.get('/me', authenticate, meController);
router.patch('/password', authenticate, validate(changePasswordSchema), changePasswordController);
router.post('/forgot-password', forgotPasswordLimiter, validate(forgotPasswordSchema), forgotPasswordController);
router.post('/reset-password/verify', authLimiter, validate(verifyResetTokenSchema), verifyResetTokenController);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), resetPasswordController);

// Google Identity Services exchange. `config` is unthrottled so the client can
// probe availability on page load; the token exchange is throttled separately.
router.get('/google/config', googleConfigController);
router.post('/google', googleLimiter, validate(googleAuthSchema), googleAuthController);
router.post('/google/finalize', authLimiter, validate(googleFinalizeSchema), googleFinalizeController);

export default router;
