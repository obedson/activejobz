import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  changePasswordController,
  loginController,
  logoutController,
  meController,
  registerController,
} from './auth.controller.js';
import { googleAuthController, googleConfigController, googleFinalizeController } from './google.controller.js';
import {
  changePasswordSchema,
  googleAuthSchema,
  googleFinalizeSchema,
  loginSchema,
  registerSchema,
} from './auth.schemas.js';

const router = Router();
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'auth' });
const googleLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'google-auth' });

router.post('/register', authLimiter, validate(registerSchema), registerController);
router.post('/login', authLimiter, validate(loginSchema), loginController);
router.post('/logout', authenticate, logoutController);
router.get('/me', authenticate, meController);
router.patch('/password', authenticate, validate(changePasswordSchema), changePasswordController);

// Google Identity Services exchange. `config` is unthrottled so the client can
// probe availability on page load; the token exchange is throttled separately.
router.get('/google/config', googleConfigController);
router.post('/google', googleLimiter, validate(googleAuthSchema), googleAuthController);
router.post('/google/finalize', authLimiter, validate(googleFinalizeSchema), googleFinalizeController);

export default router;