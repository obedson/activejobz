import type { Request, Response } from 'express';
import { posthog, posthogLogger } from '../../config/posthog.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  applyForJob,
  getSeekerApplication,
  listSavedJobs,
  listSeekerApplications,
  toggleSavedJob,
  withdrawApplication,
} from './applications.service.js';
import type { ApplicationQuery, ApplyInput } from './applications.schemas.js';

const owner = (req: Request): number => req.user!.id;

export const list = asyncHandler(async (req: Request, res: Response) => {
  const result = await listSeekerApplications(owner(req), req.query as ApplicationQuery);
  res.json({ applications: result.items, meta: result.meta });
});

export const detail = asyncHandler(async (req: Request, res: Response) => {
  res.json({ application: await getSeekerApplication(owner(req), Number(req.params.id)) });
});

export const apply = asyncHandler(async (req: Request, res: Response) => {
  const application = await applyForJob(owner(req), Number(req.params.jobId), req.body as ApplyInput);
  posthog?.capture({
    event: 'job_application_submitted',
    properties: {
      job_id: Number(req.params.jobId),
      application_id: Number(application.id),
      match_score: application.match_score == null ? null : Number(application.match_score),
      has_cover_letter: Boolean((req.body as ApplyInput).coverLetter),
    },
  });
  posthogLogger?.info('job application submitted', {
    job_id: Number(req.params.jobId),
    application_id: Number(application.id),
  });
  res.status(201).json({ application });
});

export const withdraw = asyncHandler(async (req: Request, res: Response) => {
  await withdrawApplication(owner(req), Number(req.params.id));
  posthog?.capture({ event: 'job_application_withdrawn', properties: { application_id: Number(req.params.id) } });
  res.status(204).end();
});

export const savedJobs = asyncHandler(async (req: Request, res: Response) => {
  res.json({ jobs: await listSavedJobs(owner(req)) });
});

export const toggleSaved = asyncHandler(async (req: Request, res: Response) => {
  const result = await toggleSavedJob(owner(req), Number(req.params.jobId));
  posthog?.capture({
    event: 'job_save_toggled',
    properties: { job_id: Number(req.params.jobId), saved: result.saved },
  });
  res.json(result);
});