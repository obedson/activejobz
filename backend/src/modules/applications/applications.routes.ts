import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { apply, detail, list, savedJobs, toggleSaved, withdraw } from './applications.controller.js';
import {
  applicationQuerySchema,
  applySchema,
  idParamSchema,
  jobIdParamSchema,
} from './applications.schemas.js';

const router = Router();
const seeker = [authenticate, requireRole('job_seeker')];

router.get('/applications', ...seeker, validate(applicationQuerySchema, 'query'), list);
router.get('/applications/:id', ...seeker, validate(idParamSchema, 'params'), detail);
router.post('/applications/:id/withdraw', ...seeker, validate(idParamSchema, 'params'), withdraw);
router.post('/jobs/:jobId/apply', ...seeker, validate(jobIdParamSchema, 'params'), validate(applySchema), apply);
router.get('/saved-jobs', ...seeker, savedJobs);
router.post('/saved-jobs/:jobId/toggle', ...seeker, validate(jobIdParamSchema, 'params'), toggleSaved);

export default router;