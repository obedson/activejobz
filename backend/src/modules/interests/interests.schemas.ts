import { z } from 'zod';

const stringList = z.array(z.string().trim().min(1).max(80)).max(20).default([]);

export const interestsSchema = z.object({
  targetRoles: stringList,
  skills: stringList,
  preferredLocations: stringList,
  workModes: z.array(z.enum(['remote', 'hybrid', 'onsite'])).max(3).default([]),
  salaryMin: z.number().int().min(0).nullable().optional(),
  salaryMax: z.number().int().min(0).nullable().optional(),
  salaryCurrency: z.string().trim().length(3).transform((v) => v.toUpperCase()).default('NGN'),
  onboardingCompleted: z.boolean().optional(),
}).refine(
  (data) => data.salaryMin == null || data.salaryMax == null || data.salaryMax >= data.salaryMin,
  { message: 'Maximum salary must be greater than or equal to minimum salary', path: ['salaryMax'] },
);

export type InterestsInput = z.infer<typeof interestsSchema>;
