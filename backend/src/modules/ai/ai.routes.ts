import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import { jobIdParamSchema } from '../applications/applications.schemas.js';
import { analyze, coverLetter, tailor } from './ai.controller.js';
import { coverLetterSchema } from './ai.service.js';

const router = Router();
const aiLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'ai' });

router.use(authenticate, requireRole('job_seeker'), aiLimiter);

router.post('/jobs/:jobId/analyze', validate(jobIdParamSchema, 'params'), analyze);
router.post('/jobs/:jobId/tailor-cv', validate(jobIdParamSchema, 'params'), tailor);
router.post(
  '/jobs/:jobId/cover-letter',
  validate(jobIdParamSchema, 'params'),
  validate(coverLetterSchema),
  coverLetter,
);

export default router;