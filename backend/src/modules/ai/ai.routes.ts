import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { jobIdParamSchema } from '../applications/applications.schemas.js';
import { analyze, coverLetter, tailor } from './ai.controller.js';
import { coverLetterSchema } from './ai.service.js';

const router = Router();
router.use(authenticate, requireRole('job_seeker'));

router.post('/jobs/:jobId/analyze', validate(jobIdParamSchema, 'params'), analyze);
router.post('/jobs/:jobId/tailor-cv', validate(jobIdParamSchema, 'params'), tailor);
router.post(
  '/jobs/:jobId/cover-letter',
  validate(jobIdParamSchema, 'params'),
  validate(coverLetterSchema),
  coverLetter,
);

export default router;