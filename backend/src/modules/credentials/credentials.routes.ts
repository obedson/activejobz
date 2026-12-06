import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { z } from 'zod';
import { verifyCredential } from './credentials.controller.js';

const router = Router();
router.use(authenticate, requireRole('job_seeker'));

router.post('/verify', validate(z.object({ url: z.string().trim().url().max(500) })), verifyCredential);

export default router;
