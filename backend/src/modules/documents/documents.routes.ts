import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { upload } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import { idParamSchema } from '../profile/profile.schemas.js';
import {
  confirmDocument,
  download,
  list,
  markPrimary,
  presign,
  remove,
  upload as uploadDocument,
} from './documents.controller.js';

const router = Router();
router.use(authenticate);

router.get('', requireRole('job_seeker'), list);
router.post('/presign', requireRole('job_seeker'), presign);
router.post('/confirm', requireRole('job_seeker'), confirmDocument);
router.post('', requireRole('job_seeker'), upload.single('file'), uploadDocument);
router.get('/:id/download', requireRole('job_seeker', 'employer'), validate(idParamSchema, 'params'), download);
router.post('/:id/primary', requireRole('job_seeker'), validate(idParamSchema, 'params'), markPrimary);
router.delete('/:id', requireRole('job_seeker'), validate(idParamSchema, 'params'), remove);

export default router;
