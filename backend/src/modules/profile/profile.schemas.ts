import { z } from 'zod';
import { optionalSafeUrl } from '../../utils/sql.js';

const nullableString = (max: number) => z.string().trim().max(max).nullable().optional();
const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .nullable()
  .optional();

export const personalInfoSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: nullableString(32),
  headline: nullableString(200),
  summary: z.string().max(5000).nullable().optional(),
  location: nullableString(200),
  city: nullableString(100),
  country: nullableString(100),
  postalCode: nullableString(20),
  linkedinUrl: optionalSafeUrl,
  websiteUrl: optionalSafeUrl,
  learningPlatform: z.string().trim().max(50).nullable().optional(),
  learningProfileUrl: optionalSafeUrl,
  yearsExperience: z.number().int().min(0).max(60).nullable().optional(),
  currentTitle: nullableString(200),
});

export const educationSchema = z.object({
  institution: z.string().trim().min(1).max(200),
  degree: nullableString(200),
  fieldOfStudy: nullableString(200),
  startDate: dateField,
  endDate: dateField,
  currentlyEnrolled: z.boolean().optional(),
  gpa: nullableString(20),
  description: z.string().max(2000).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const experienceSchema = z.object({
  title: z.string().trim().min(1).max(200),
  company: nullableString(200),
  location: nullableString(200),
  startDate: dateField,
  endDate: dateField,
  currentlyEmployed: z.boolean().optional(),
  achievements: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
  description: z.string().max(3000).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const skillSchema = z.object({
  name: z.string().trim().min(1).max(100),
  level: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).nullable().optional(),
  category: nullableString(100),
  yearsExperience: z.number().int().min(0).max(60).nullable().optional(),
  context: nullableString(500),
});

export const certificationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  issuingOrganization: nullableString(200),
  issueDate: dateField,
  expirationDate: dateField,
  credentialId: nullableString(100),
  credentialUrl: optionalSafeUrl,
  credentialSource: z.string().trim().max(30).nullable().optional(),
  verificationStatus: z.enum(['verified', 'unverified']).nullable().optional(),
});

export const refereeSchema = z.object({
  name: z.string().trim().min(1).max(200),
  title: nullableString(200),
  company: nullableString(200),
  email: z.string().trim().max(255).email().nullable().optional(),
  phone: nullableString(32),
  relationship: nullableString(200),
});

const atLeastOneField = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema.partial().refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const educationUpdateSchema = atLeastOneField(educationSchema);
export const experienceUpdateSchema = atLeastOneField(experienceSchema);
export const skillUpdateSchema = atLeastOneField(skillSchema);
export const certificationUpdateSchema = atLeastOneField(certificationSchema);
export const refereeUpdateSchema = atLeastOneField(refereeSchema);

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type PersonalInfoInput = z.infer<typeof personalInfoSchema>;
export type EducationInput = z.infer<typeof educationSchema>;
export type ExperienceInput = z.infer<typeof experienceSchema>;
export type SkillInput = z.infer<typeof skillSchema>;
export type CertificationInput = z.infer<typeof certificationSchema>;
export type RefereeInput = z.infer<typeof refereeSchema>;
export type EducationUpdateInput = z.infer<typeof educationUpdateSchema>;
export type ExperienceUpdateInput = z.infer<typeof experienceUpdateSchema>;
export type SkillUpdateInput = z.infer<typeof skillUpdateSchema>;
export type CertificationUpdateInput = z.infer<typeof certificationUpdateSchema>;
export type RefereeUpdateInput = z.infer<typeof refereeUpdateSchema>;
