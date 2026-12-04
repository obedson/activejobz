import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { companyBySlug, companies, getJob, listJobs } from './jobs.controller.js';
import { idParamSchema, jobQuerySchema, slugParamSchema } from './jobs.schemas.js';

const router = Router();

router.get('/jobs', validate(jobQuerySchema, 'query'), listJobs);
router.get('/jobs/:id', validate(idParamSchema, 'params'), getJob);
router.get('/companies', companies);
router.get('/companies/:slug', validate(slugParamSchema, 'params'), companyBySlug);

export default router;