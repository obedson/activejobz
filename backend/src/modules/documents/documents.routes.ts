import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { upload } from '../../middleware/upload.js';
import { idParamSchema } from '../profile/profile.schemas.js';
import { download, list, markPrimary, remove, upload as uploadDocument } from './documents.controller.js';

const router = Router();
router.use(authenticate, requireRole('job_seeker'));

router.get('/', list);
router.post('/', upload.single('file'), uploadDocument);
router.get('/:id/download', validate(idParamSchema, 'params'), download);
router.post('/:id/primary', validate(idParamSchema, 'params'), markPrimary);
router.delete('/:id', validate(idParamSchema, 'params'), remove);

export default router;