import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { analyzeJob, generateCoverLetter, tailorCv } from './ai.service.js';

const owner = (req: Request): number => req.user!.id;

export const analyze = asyncHandler(async (req: Request, res: Response) => {
  res.json(await analyzeJob(owner(req), Number(req.params.jobId)));
});

export const tailor = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json(await tailorCv(owner(req), Number(req.params.jobId)));
});

export const coverLetter = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json(await generateCoverLetter(owner(req), Number(req.params.jobId), req.body));
});