import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { upload } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import { idParamSchema } from '../profile/profile.schemas.js';
import { download, list, markPrimary, remove, upload as uploadDocument } from './documents.controller.js';

const router = Router();
router.use(authenticate);

router.get('/', requireRole('job_seeker'), list);
router.post('/', requireRole('job_seeker'), upload.single('file'), uploadDocument);
router.get('/:id/download', requireRole('job_seeker', 'employer'), validate(idParamSchema, 'params'), download);
router.post('/:id/primary', requireRole('job_seeker'), validate(idParamSchema, 'params'), markPrimary);
router.delete('/:id', requireRole('job_seeker'), validate(idParamSchema, 'params'), remove);

export default router;
