import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParamSchema } from '../profile/profile.schemas.js';
import { createTracker, getTrackers, removeTracker, resolveTrackerUrl } from './external-jobs.controller.js';
import { trackerCreateSchema, trackerResolveSchema } from './external-jobs.schemas.js';

const router = Router();
router.use(authenticate, requireRole('job_seeker'));

router.get('/', getTrackers);
router.post('/resolve', validate(trackerResolveSchema), resolveTrackerUrl);
router.post('/', validate(trackerCreateSchema), createTracker);
router.delete('/:id', validate(idParamSchema, 'params'), removeTracker);

export default router;
