import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { getMyInterests, saveMyInterests } from './interests.controller.js';
import { interestsSchema } from './interests.schemas.js';

const router = Router();
router.use(authenticate, requireRole('job_seeker'));

router.get('/', getMyInterests);
router.put('/', validate(interestsSchema), saveMyInterests);

export default router;
