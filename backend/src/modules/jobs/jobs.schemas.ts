import { z } from 'zod';

const nullableString = (max: number) => z.string().trim().max(max).nullable().optional();

const baseJobShape = {
  title: z.string().trim().min(3).max(255),
  description: z.string().min(10),
  requirements: z.string().max(10000).nullable().optional(),
  responsibilities: z.string().max(10000).nullable().optional(),
  employmentType: z.enum(['full_time', 'part_time', 'contract', 'internship', 'temporary']).nullable().optional(),
  workMode: z.enum(['remote', 'hybrid', 'onsite']).nullable().optional(),
  location: nullableString(200),
  city: nullableString(100),
  country: nullableString(100),
  salaryMin: z.number().int().min(0).nullable().optional(),
  salaryMax: z.number().int().min(0).nullable().optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, 'Use ISO datetime').nullable().optional(),
};

const salaryRangeRefine = (data: { salaryMin?: number | null; salaryMax?: number | null }) =>
  data.salaryMin == null || data.salaryMax == null || data.salaryMax >= data.salaryMin;

export const jobCreateSchema = z
  .object({
    ...baseJobShape,
    salaryCurrency: z.string().trim().length(3).transform((v) => v.toUpperCase()).default('NGN'),
    status: z.enum(['draft', 'published']).optional(),
  })
  .refine(salaryRangeRefine, {
    message: 'Maximum salary must be greater than or equal to minimum salary',
    path: ['salaryMax'],
  });

export const jobUpdateSchema = z
  .object({
    ...baseJobShape,
    salaryCurrency: z.string().trim().length(3).transform((v) => v.toUpperCase()).optional(),
    status: z.enum(['draft', 'published', 'closed', 'archived']).optional(),
  })
  .partial()
  .refine(salaryRangeRefine, {
    message: 'Maximum salary must be greater than or equal to minimum salary',
    path: ['salaryMax'],
  });

export const jobQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  location: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  employmentType: z.enum(['full_time', 'part_time', 'contract', 'internship', 'temporary']).optional(),
  workMode: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  employerId: z.coerce.number().int().positive().optional(),
  status: z.enum(['draft', 'published', 'closed', 'archived']).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
export const slugParamSchema = z.object({ slug: z.string().trim().min(1).max(220) });

export type JobCreateInput = z.infer<typeof jobCreateSchema>;
export type JobUpdateInput = z.infer<typeof jobUpdateSchema>;
export type JobQuery = z.infer<typeof jobQuerySchema>;
