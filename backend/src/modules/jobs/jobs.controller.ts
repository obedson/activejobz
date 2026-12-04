import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getCompanyBySlug, getPublicJob, listCompanies, listPublicJobs } from './jobs.service.js';

export const listJobs = asyncHandler(async (req: Request, res: Response) => {
  const result = await listPublicJobs(req.query as never);
  res.json({ jobs: result.items, meta: result.meta });
});

export const getJob = asyncHandler(async (req: Request, res: Response) => {
  res.json({ job: await getPublicJob(Number(req.params.id)) });
});

export const companies = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ companies: await listCompanies() });
});

export const companyBySlug = asyncHandler(async (req: Request, res: Response) => {
  res.json({ company: await getCompanyBySlug(String(req.params.slug)) });
});