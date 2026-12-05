import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveAtsFromUrl } from '../src/modules/external-jobs/ats-resolver.js';
import { buildSearchCacheKey } from '../src/modules/external-jobs/external-jobs.service.js';
import { normalizeTregJobs } from '../src/modules/external-jobs/treg.client.js';

describe('ATS resolver', () => {
  it('detects Greenhouse boards', () => {
    const res = resolveAtsFromUrl('https://job-boards.greenhouse.io/discord');
    expect(res).toMatchObject({
      supported: true,
      atsProvider: 'greenhouse',
      toolId: 'greenhouse.companies.jobs',
      boardToken: 'discord',
      upsellRequired: false,
    });
  });

  it('detects Ashby, Lever, Lever EU, SmartRecruiters, and Workable boards', () => {
    expect(resolveAtsFromUrl('https://jobs.ashbyhq.com/ramp')).toMatchObject({
      supported: true,
      atsProvider: 'ashby',
      boardToken: 'ramp',
    });
    expect(resolveAtsFromUrl('https://jobs.lever.co/spotify')).toMatchObject({
      supported: true,
      atsProvider: 'lever',
      boardToken: 'spotify',
    });
    expect(resolveAtsFromUrl('https://jobs.eu.lever.co/leverdemo')).toMatchObject({
      supported: true,
      atsProvider: 'lever_eu',
      boardToken: 'leverdemo',
    });
    expect(resolveAtsFromUrl('https://careers.smartrecruiters.com/Canva')).toMatchObject({
      supported: true,
      atsProvider: 'smartrecruiters',
      boardToken: 'Canva',
    });
    expect(resolveAtsFromUrl('https://apply.workable.com/huggingface')).toMatchObject({
      supported: true,
      atsProvider: 'workable',
      boardToken: 'huggingface',
    });
  });

  it('flags unsupported custom careers URLs with upsellRequired=true', () => {
    const res = resolveAtsFromUrl('https://careers.example.com/jobs');
    expect(res.supported).toBe(false);
    expect(res.upsellRequired).toBe(true);
  });
});

describe('treg job normalizer', () => {
  it('normalizes Greenhouse jobs without storing full descriptions', () => {
    const jobs = normalizeTregJobs(
      'greenhouse',
      'free',
      {
        jobs: [
          {
            id: 8945798002,
            title: 'Account Executive',
            company_name: 'Discord',
            absolute_url: 'https://job-boards.greenhouse.io/discord/jobs/8945798002',
            location: { name: 'New York, NY' },
            first_published: '2026-11-19T21:12:00-05:00',
          },
        ],
      },
      'Discord',
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      provider: 'greenhouse',
      externalId: '8945798002',
      companyName: 'Discord',
      title: 'Account Executive',
      location: 'New York, NY',
      sourceUrl: 'https://job-boards.greenhouse.io/discord/jobs/8945798002',
      tierRequired: 'free',
    });
  });

  it('normalizes Crawl4AI RemoteOK jobs and truncates raw summaries to <= 240 chars', () => {
    const longDesc = 'A'.repeat(500);
    const jobs = normalizeTregJobs('crawl4ai_remoteok', 'pro', {
      rows: [
        {
          title: 'Staff Engineer',
          company: 'Healthie',
          location: 'Worldwide',
          url: 'https://remoteok.com/remote-jobs/123',
          tags: ['programming', 'typescript'],
          description: longDesc,
          date: '2026-12-04T05:40:10+00:00',
        },
      ],
    });
    expect(jobs).toHaveLength(1);
    expect(jobs[0].workMode).toBe('remote');
    expect(jobs[0].rawSummary?.length).toBeLessThanOrEqual(240);
    expect(jobs[0].tags).toEqual(['programming', 'typescript']);
  });
});

describe('search cache key & Paystack signature', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('produces deterministic SHA-256 keys', () => {
    const k1 = buildSearchCacheKey('crawl4ai.remoteok.search.jobs', { keyword: 'react', limit: 15 });
    const k2 = buildSearchCacheKey('crawl4ai.remoteok.search.jobs', { keyword: 'react', limit: 15 });
    const k3 = buildSearchCacheKey('crawl4ai.remoteok.search.jobs', { keyword: 'python', limit: 15 });
    expect(k1).toHaveLength(64);
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
  });

  it('verifies valid Paystack HMAC-SHA512 webhook signatures and rejects forged ones', async () => {
    vi.resetModules();
    vi.stubEnv('PAYSTACK_SECRET_KEY', 'sk_test_mock_secret');
    const { verifyPaystackSignature } = await import('../src/modules/billing/billing.service.js');
    const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'ref_123' } }));
    const sig = crypto.createHmac('sha512', 'sk_test_mock_secret').update(body).digest('hex');

    expect(verifyPaystackSignature(body, sig)).toBe(true);
    expect(verifyPaystackSignature(body, '0'.repeat(sig.length))).toBe(false);
    expect(verifyPaystackSignature(body, undefined)).toBe(false);
  });
});
