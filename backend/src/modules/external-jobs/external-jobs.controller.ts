import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { posthog } from '../../config/posthog.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { resolveAtsFromUrl } from './ats-resolver.js';
import type { ExternalJobQuery, MarketSearchInput, TrackerCreateInput } from './external-jobs.schemas.js';
import {
  addTracker,
  deleteTracker,
  listExternalJobs,
  listTrackers,
  rankExternalJobsWithAi,
  refreshForUser,
  runMarketSearch,
  runScheduledSync,
} from './external-jobs.service.js';

export const resolveTrackerUrl = asyncHandler(async (req: Request, res: Response) => {
  const { careersUrl } = req.body as { careersUrl: string };
  res.json({ resolution: resolveAtsFromUrl(careersUrl) });
});

export const getTrackers = asyncHandler(async (req: Request, res: Response) => {
  const trackers = await listTrackers(req.user!.id);
  res.json({ trackers });
});

export const createTracker = asyncHandler(async (req: Request, res: Response) => {
  const tracker = await addTracker(req.user!.id, req.body as TrackerCreateInput);
  posthog?.capture({ event: 'company_tracker_added' });
  res.status(201).json({ tracker });
});

export const removeTracker = asyncHandler(async (req: Request, res: Response) => {
  await deleteTracker(req.user!.id, Number(req.params.id));
  res.status(204).end();
});

export const getExternalJobs = asyncHandler(async (req: Request, res: Response) => {
  const result = await listExternalJobs(req.user!.id, req.query as unknown as ExternalJobQuery);
  res.json({ jobs: result.items, meta: result.meta, planSlug: result.planSlug });
});

export const searchMarketJobs = asyncHandler(async (req: Request, res: Response) => {
  const result = await runMarketSearch(req.user!.id, req.body as MarketSearchInput);
  posthog?.capture({ event: 'market_job_search_run' });
  res.json(result);
});

export const refreshExternalJobs = asyncHandler(async (req: Request, res: Response) => {
  const result = await refreshForUser(req.user!.id);
  res.json(result);
});

export const rankExternalJobs = asyncHandler(async (req: Request, res: Response) => {
  const result = await rankExternalJobsWithAi(req.user!.id);
  res.json(result);
});

export const triggerCronSync = asyncHandler(async (req: Request, res: Response) => {
  if (!env.cronSecret) {
    throw new ApiError(503, 'CRON_SECRET is not configured on the server');
  }
  const provided = req.header('x-cron-secret') ?? '';
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(env.cronSecret, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw ApiError.unauthorized('Invalid cron secret');
  }
  const run = await runScheduledSync('cron');
  res.json({ run });
});
