import { z } from 'zod';
import { isSafeHttpUrl } from '../../utils/sql.js';

export const trackerResolveSchema = z.object({
  careersUrl: z
    .string()
    .trim()
    .min(4)
    .max(500)
    .refine((v) => isSafeHttpUrl(v), { message: 'Careers URL must start with http:// or https://' }),
});

export const trackerCreateSchema = z.object({
  companyName: z.string().trim().min(1).max(200),
  careersUrl: z
    .string()
    .trim()
    .min(4)
    .max(500)
    .refine((v) => isSafeHttpUrl(v), { message: 'Careers URL must start with http:// or https://' }),
});

export const externalJobQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  workMode: z.enum(['remote', 'hybrid', 'onsite', 'unknown']).optional(),
  provider: z.string().trim().max(60).optional(),
  tier: z.enum(['free', 'pro', 'premium']).optional(),
  onlyTracked: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export const marketSearchSchema = z.object({
  keyword: z.string().trim().min(2).max(120),
  location: z.string().trim().max(120).optional(),
  remoteOnly: z.boolean().optional(),
  sources: z.array(z.string().trim().max(80)).max(6).optional(),
});

export type TrackerCreateInput = z.infer<typeof trackerCreateSchema>;
export type ExternalJobQuery = z.infer<typeof externalJobQuerySchema>;
export type MarketSearchInput = z.infer<typeof marketSearchSchema>;
