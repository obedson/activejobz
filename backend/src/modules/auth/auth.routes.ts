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
import { changePasswordSchema, loginSchema, registerSchema } from './auth.schemas.js';

const router = Router();
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'auth' });

router.post('/register', authLimiter, validate(registerSchema), registerController);
router.post('/login', authLimiter, validate(loginSchema), loginController);
router.post('/logout', authenticate, logoutController);
router.get('/me', authenticate, meController);
router.patch('/password', authenticate, validate(changePasswordSchema), changePasswordController);

export default router;
