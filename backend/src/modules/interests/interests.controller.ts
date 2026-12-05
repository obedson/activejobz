import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type { InterestsInput } from './interests.schemas.js';
import { getInterests, upsertInterests } from './interests.service.js';

export const getMyInterests = asyncHandler(async (req: Request, res: Response) => {
  const interests = await getInterests(req.user!.id);
  res.json({ interests });
});

export const saveMyInterests = asyncHandler(async (req: Request, res: Response) => {
  const interests = await upsertInterests(req.user!.id, req.body as InterestsInput);
  res.json({ interests });
});
