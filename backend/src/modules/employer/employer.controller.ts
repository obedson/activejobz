import type { Request, Response } from 'express';
import { posthog } from '../../config/posthog.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createJob,
  deleteJob,
  getApplicant,
  getCompanyProfile,
  getDashboard,
  getJob,
  listApplicants,
  listJobs,
  updateCompanyProfile,
  updateJob,
  updateStatus,
} from './employer.service.js';
import type { CompanyProfileInput } from './employer.schemas.js';
import type { JobCreateInput, JobQuery, JobUpdateInput } from '../jobs/jobs.schemas.js';
import type { ApplicationQuery, StatusUpdateInput } from '../applications/applications.schemas.js';

const owner = (req: Request): number => req.user!.id;

export const company = asyncHandler(async (req: Request, res: Response) => {
  res.json({ company: await getCompanyProfile(owner(req)) });
});

export const saveCompany = asyncHandler(async (req: Request, res: Response) => {
  res.json({ company: await updateCompanyProfile(owner(req), req.body as CompanyProfileInput) });
});

export const dashboard = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getDashboard(owner(req)));
});

export const jobs = asyncHandler(async (req: Request, res: Response) => {
  const result = await listJobs(owner(req), req.query as JobQuery);
  res.json({ jobs: result.items, meta: result.meta });
});

export const jobDetail = asyncHandler(async (req: Request, res: Response) => {
  res.json({ job: await getJob(owner(req), Number(req.params.id)) });
});

export const newJob = asyncHandler(async (req: Request, res: Response) => {
  const job = await createJob(owner(req), req.body as JobCreateInput);
  posthog?.capture({
    event: 'job_posted',
    properties: { job_id: Number(job.id), status: job.status == null ? null : String(job.status) },
  });
  res.status(201).json({ job });
});

export const editJob = asyncHandler(async (req: Request, res: Response) => {
  res.json({ job: await updateJob(owner(req), Number(req.params.id), req.body as JobUpdateInput) });
});

export const removeJob = asyncHandler(async (req: Request, res: Response) => {
  await deleteJob(owner(req), Number(req.params.id));
  res.status(204).end();
});

export const applicants = asyncHandler(async (req: Request, res: Response) => {
  const result = await listApplicants(owner(req), Number(req.params.jobId), req.query as ApplicationQuery);
  res.json({ applications: result.items, meta: result.meta });
});

export const applicantDetail = asyncHandler(async (req: Request, res: Response) => {
  res.json({ application: await getApplicant(owner(req), Number(req.params.id)) });
});

export const changeStatus = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as StatusUpdateInput;
  const application = await updateStatus(owner(req), Number(req.params.id), input, owner(req));
  posthog?.capture({
    event: 'applicant_status_changed',
    properties: { application_id: Number(req.params.id), status: input.status },
  });
  res.json({ application });
});