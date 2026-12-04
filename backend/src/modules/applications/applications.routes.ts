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
router.use(authenticate, requireRole('job_seeker'));

router.get('/applications', validate(applicationQuerySchema, 'query'), list);
router.get('/applications/:id', validate(idParamSchema, 'params'), detail);
router.post('/applications/:id/withdraw', validate(idParamSchema, 'params'), withdraw);
router.post('/jobs/:jobId/apply', validate(jobIdParamSchema, 'params'), validate(applySchema), apply);
router.get('/saved-jobs', savedJobs);
router.post('/saved-jobs/:jobId/toggle', validate(jobIdParamSchema, 'params'), toggleSaved);

export default router;