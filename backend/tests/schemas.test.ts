import { describe, expect, it } from 'vitest';
import { jobCreateSchema, jobQuerySchema, jobUpdateSchema } from '../src/modules/jobs/jobs.schemas.js';
import {
  applicationQuerySchema,
  applySchema,
  idParamSchema,
  statusUpdateSchema,
} from '../src/modules/applications/applications.schemas.js';
import { personalInfoSchema, skillSchema } from '../src/modules/profile/profile.schemas.js';
import { companyProfileSchema } from '../src/modules/employer/employer.schemas.js';

describe('jobCreateSchema', () => {
  it('applies the default currency', () => {
    const result = jobCreateSchema.safeParse({ title: 'Backend Engineer', description: 'Build APIs' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.salaryCurrency).toBe('NGN');
  });

  it('enforces minimum lengths', () => {
    expect(jobCreateSchema.safeParse({ title: 'ab', description: 'Build APIs' }).success).toBe(false);
    expect(jobCreateSchema.safeParse({ title: 'Backend Engineer', description: 'short' }).success).toBe(false);
  });

  it('rejects a malformed expiry date', () => {
    expect(jobCreateSchema.safeParse({ title: 'Backend Engineer', description: 'Build APIs', expiresAt: '2026-12-31' }).success).toBe(false);
    expect(jobCreateSchema.safeParse({ title: 'Backend Engineer', description: 'Build APIs', expiresAt: '2026-12-31T09:00' }).success).toBe(true);
  });

  it('allows partial updates', () => {
    expect(jobUpdateSchema.safeParse({ title: 'New title' }).success).toBe(true);
  });
});

describe('jobQuerySchema', () => {
  it('coerces pagination numbers and validates status', () => {
    expect(jobQuerySchema.safeParse({ page: '2', limit: '5', status: 'published' }).success).toBe(true);
    expect(jobQuerySchema.safeParse({ status: 'nope' }).success).toBe(false);
  });
});

describe('application schemas', () => {
  it('validates apply input with optional cover letter', () => {
    expect(applySchema.safeParse({}).success).toBe(true);
    expect(applySchema.safeParse({ coverLetter: 'Hello', documentId: 3 }).success).toBe(true);
    expect(applySchema.safeParse({ documentId: -1 }).success).toBe(false);
  });

  it('restricts status updates to the allowed set', () => {
    expect(statusUpdateSchema.safeParse({ status: 'shortlisted' }).success).toBe(true);
    expect(statusUpdateSchema.safeParse({ status: 'pending' }).success).toBe(false);
  });

  it('coerces id params', () => {
    expect(idParamSchema.parse({ id: '42' })).toEqual({ id: 42 });
  });

  it('coerces the application query', () => {
    expect(applicationQuerySchema.parse({ jobId: '7', page: '1' })).toEqual({ jobId: 7, page: 1 });
  });
});

describe('profile schemas', () => {
  it('validates a complete personal profile', () => {
    const input = {
      firstName: 'Ada',
      lastName: 'Lovelace',
      headline: 'Engineer',
      yearsExperience: 5,
      phone: '+23480000000',
      summary: null,
      location: 'Lagos',
      city: 'Lagos',
      country: 'Nigeria',
      postalCode: '100001',
      linkedinUrl: null,
      websiteUrl: null,
      currentTitle: 'Engineer',
    };
    expect(personalInfoSchema.safeParse(input).success).toBe(true);
  });

  it('enforces the experience bounds', () => {
    expect(personalInfoSchema.safeParse({ firstName: 'A', lastName: 'B', yearsExperience: 61 }).success).toBe(false);
    expect(personalInfoSchema.safeParse({ firstName: 'A', lastName: 'B', yearsExperience: -1 }).success).toBe(false);
  });

  it('restricts skill levels', () => {
    expect(skillSchema.safeParse({ name: 'React', level: 'expert' }).success).toBe(true);
    expect(skillSchema.safeParse({ name: 'React', level: 'godlike' }).success).toBe(false);
  });
});

describe('companyProfileSchema', () => {
  it('requires a company name', () => {
    expect(companyProfileSchema.safeParse({ companyName: 'Acme' }).success).toBe(true);
    expect(companyProfileSchema.safeParse({ companyName: '' }).success).toBe(false);
  });
});