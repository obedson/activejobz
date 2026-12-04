import { z } from 'zod';

export const companyProfileSchema = z.object({
  companyName: z.string().trim().min(1).max(200),
  industry: z.string().trim().max(100).nullable().optional(),
  companySize: z.string().trim().max(50).nullable().optional(),
  website: z.string().trim().max(500).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  location: z.string().trim().max(200).nullable().optional(),
  isPublished: z.boolean().optional(),
});

export type CompanyProfileInput = z.infer<typeof companyProfileSchema>;