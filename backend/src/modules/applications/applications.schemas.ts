import { z } from 'zod';

export const APPLICATION_STATUSES = ['submitted', 'under_review', 'shortlisted', 'rejected', 'hired'] as const;

export const applySchema = z.object({
  coverLetter: z.string().max(5000).nullable().optional(),
  documentId: z.number().int().positive().nullable().optional(),
});

export const statusUpdateSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  note: z.string().max(2000).nullable().optional(),
});

export const applicationQuerySchema = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  jobId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
export const jobIdParamSchema = z.object({ jobId: z.coerce.number().int().positive() });

export type ApplyInput = z.infer<typeof applySchema>;
export type StatusUpdateInput = z.infer<typeof statusUpdateSchema>;
export type ApplicationQuery = z.infer<typeof applicationQuerySchema>;