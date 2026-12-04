import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  applicantDetail,
  applicants,
  changeStatus,
  company,
  dashboard,
  editJob,
  jobDetail,
  jobs,
  newJob,
  removeJob,
  saveCompany,
} from './employer.controller.js';
import { companyProfileSchema } from './employer.schemas.js';
import { jobCreateSchema, jobQuerySchema, jobUpdateSchema, idParamSchema } from '../jobs/jobs.schemas.js';
import { applicationQuerySchema, idParamSchema as applicationIdParam, jobIdParamSchema, statusUpdateSchema } from '../applications/applications.schemas.js';

const router = Router();
router.use(authenticate, requireRole('employer'));

router.get('/company', company);
router.put('/company', validate(companyProfileSchema), saveCompany);
router.get('/dashboard', dashboard);

router.get('/jobs', validate(jobQuerySchema, 'query'), jobs);
router.post('/jobs', validate(jobCreateSchema), newJob);
router.get('/jobs/:id', validate(idParamSchema, 'params'), jobDetail);
router.patch('/jobs/:id', validate(idParamSchema, 'params'), validate(jobUpdateSchema), editJob);
router.delete('/jobs/:id', validate(idParamSchema, 'params'), removeJob);

router.get('/jobs/:jobId/applicants', validate(jobIdParamSchema, 'params'), validate(applicationQuerySchema, 'query'), applicants);
router.get('/applications/:id', validate(applicationIdParam, 'params'), applicantDetail);
router.patch('/applications/:id/status', validate(applicationIdParam, 'params'), validate(statusUpdateSchema), changeStatus);

export default router;