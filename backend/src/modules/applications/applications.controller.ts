import type { Request, Response } from 'express';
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
  res.status(201).json({ application });
});

export const withdraw = asyncHandler(async (req: Request, res: Response) => {
  await withdrawApplication(owner(req), Number(req.params.id));
  res.status(204).end();
});

export const savedJobs = asyncHandler(async (req: Request, res: Response) => {
  res.json({ jobs: await listSavedJobs(owner(req)) });
});

export const toggleSaved = asyncHandler(async (req: Request, res: Response) => {
  const result = await toggleSavedJob(owner(req), Number(req.params.jobId));
  res.json(result);
});