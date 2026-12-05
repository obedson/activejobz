import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  getExternalJobs,
  rankExternalJobs,
  refreshExternalJobs,
  searchMarketJobs,
} from './external-jobs.controller.js';
import { externalJobQuerySchema, marketSearchSchema } from './external-jobs.schemas.js';

const router = Router();
const discoveryLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'extjobs' });

router.use(authenticate, requireRole('job_seeker'));

router.get('/', validate(externalJobQuerySchema, 'query'), getExternalJobs);
router.post('/search', discoveryLimiter, validate(marketSearchSchema), searchMarketJobs);
router.post('/refresh', discoveryLimiter, refreshExternalJobs);
router.post('/rank', discoveryLimiter, rankExternalJobs);

export default router;
