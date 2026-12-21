import type { Request, Response } from 'express';
import { posthog } from '../../config/posthog.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { analyzeJob, generateCoverLetter, tailorCv } from './ai.service.js';

const owner = (req: Request): number => req.user!.id;

export const analyze = asyncHandler(async (req: Request, res: Response) => {
  const result = await analyzeJob(owner(req), Number(req.params.jobId));
  posthog?.capture({ event: 'job_analyzed_with_ai', properties: { job_id: Number(req.params.jobId) } });
  res.json(result);
});

export const tailor = asyncHandler(async (req: Request, res: Response) => {
  const result = await tailorCv(owner(req), Number(req.params.jobId));
  posthog?.capture({ event: 'cv_tailored_with_ai', properties: { job_id: Number(req.params.jobId) } });
  res.status(201).json(result);
});

export const coverLetter = asyncHandler(async (req: Request, res: Response) => {
  const result = await generateCoverLetter(owner(req), Number(req.params.jobId), req.body);
  posthog?.capture({ event: 'cover_letter_generated', properties: { job_id: Number(req.params.jobId) } });
  res.status(201).json(result);
});