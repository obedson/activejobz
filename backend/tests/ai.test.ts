import { afterEach, describe, expect, it, vi } from 'vitest';

describe('AI CV tailoring and fit analysis', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('normalizes nullable fields, bullet arrays, object skills, string certs, and wrappers', async () => {
    const { parseTailoredCv } = await import('../src/modules/ai/ai.service.js');

    const parsed = parseTailoredCv({
      cv: {
        headline: null,
        summary: 'Frontend engineer with 5 years of React and TypeScript experience.',
        skills: [{ name: 'React' }, { name: 'TypeScript' }, { name: 'react' }, 'Next.js'],
        experience: [
          {
            role: 'Frontend Developer',
            company: 'Acme',
            start_date: 2021,
            endDate: null,
            bullets: ['Built reusable shadcn/ui components', '- Improved Core Web Vitals by 35%'],
          },
        ],
        education: [
          {
            university: 'UNILAG',
            degree: null,
            field_of_study: 'Computer Science',
            graduationYear: 2020,
          },
        ],
        certifications: ['AWS Cloud Practitioner', { title: 'Meta Frontend', issuer: null }],
      },
    });

    expect(parsed).toEqual({
      headline: '',
      summary: 'Frontend engineer with 5 years of React and TypeScript experience.',
      skills: ['React', 'TypeScript', 'Next.js'],
      experience: [
        {
          title: 'Frontend Developer',
          company: 'Acme',
          location: undefined,
          startDate: '2021',
          endDate: undefined,
          description: '- Built reusable shadcn/ui components\n- Improved Core Web Vitals by 35%',
        },
      ],
      education: [
        {
          institution: 'UNILAG',
          degree: undefined,
          fieldOfStudy: 'Computer Science',
          startDate: undefined,
          endDate: '2020',
        },
      ],
      certifications: [
        { name: 'AWS Cloud Practitioner' },
        { name: 'Meta Frontend', issuingOrganization: undefined },
      ],
    });
  });

  it('rejects unrelated objects and completely empty CV structures', async () => {
    const { ApiError } = await import('../src/utils/ApiError.js');
    const { parseTailoredCv } = await import('../src/modules/ai/ai.service.js');

    let thrown: unknown;
    try {
      parseTailoredCv({ error: 'unexpected' });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(ApiError);
    expect((thrown as InstanceType<typeof ApiError>).status).toBe(502);
    expect((thrown as Error).message).toMatch(/expected CV structure/);

    expect(() =>
      parseTailoredCv({
        headline: null,
        summary: null,
        skills: null,
        experience: null,
        education: null,
        certifications: null,
      }),
    ).toThrow(/expected CV structure/);
  });

  it('tailorCv retries once when first JSON fails structure validation and builds a PDF', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');

    const mockExecute = vi.fn().mockResolvedValue({ insertId: 99 });
    vi.doMock('../src/config/db.js', () => ({
      execute: mockExecute,
      query: vi.fn(),
    }));
    vi.doMock('../src/modules/jobs/jobs.service.js', () => ({
      getPublicJob: vi.fn().mockResolvedValue({
        id: 12,
        title: 'Senior Frontend Engineer',
        companyName: 'Active Corp',
        description: 'Build React and TypeScript design systems.',
        requirements: '3+ years React, TypeScript, Tailwind CSS',
        location: 'Remote',
      }),
    }));
    vi.doMock('../src/modules/profile/profile.service.js', () => ({
      getFullProfile: vi.fn().mockResolvedValue({
        personal: { firstName: 'Ada', lastName: 'Lovelace', phone: '+2348000000000' },
        profile: {
          headline: null,
          summary: null,
          location: 'Lagos',
          city: null,
          country: null,
          postalCode: null,
          linkedinUrl: 'https://linkedin.com/in/ada',
          websiteUrl: null,
          learningPlatform: null,
          learningProfileUrl: null,
          yearsExperience: null,
          currentTitle: null,
          primaryDocumentId: 5,
        },
        education: [],
        experience: [],
        skills: [],
        certifications: [],
        referees: [],
      }),
    }));
    vi.doMock('../src/modules/documents/documents.service.js', () => ({
      getPrimaryCv: vi.fn().mockResolvedValue({
        id: 5,
        file_path: 'cvs/ada.pdf',
        mime_type: 'application/pdf',
      }),
      listByKind: vi.fn().mockResolvedValue([]),
    }));
    vi.doMock('../src/utils/storage.js', () => ({
      getObject: vi.fn().mockResolvedValue(Buffer.from('mock-pdf')),
      writeGeneratedFile: vi.fn().mockResolvedValue('generated/cv-99.pdf'),
      deleteObject: vi.fn().mockResolvedValue(undefined),
    }));
    vi.doMock('../src/utils/documentText.js', () => ({
      extractDocumentText: vi.fn().mockResolvedValue({
        text: 'Ada Lovelace - Senior Frontend Engineer with 5 years of experience in React, TypeScript, Next.js.',
        truncated: false,
        kind: 'pdf',
      }),
    }));

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"unexpected": "payload"}' }, finish_reason: 'stop' }],
        }),
        text: async () => '',
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  headline: 'Senior Frontend Engineer',
                  summary: '5 years of experience building React and TypeScript applications.',
                  skills: ['React', 'TypeScript', 'Next.js'],
                  experience: [
                    {
                      title: 'Frontend Engineer',
                      company: 'TechCo',
                      startDate: '2021',
                      endDate: null,
                      description: ['Built reusable UI components', 'Improved Core Web Vitals'],
                    },
                  ],
                  education: [],
                  certifications: null,
                }),
              },
              finish_reason: 'stop',
            },
          ],
        }),
        text: async () => '',
      });
    vi.stubGlobal('fetch', fetchMock);

    const { tailorCv } = await import('../src/modules/ai/ai.service.js');
    const result = await tailorCv(7, 12);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect((result.document as { id: number; fileName: string }).id).toBe(99);
    expect((result.document as { fileName: string }).fileName).toBe('CV - Senior Frontend Engineer.pdf');
    expect((result.content as { skills: string[] }).skills).toEqual(['React', 'TypeScript', 'Next.js']);
  });

  it('analyzeJob factors uploaded CV text into match score when structured profile is sparse', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');

    vi.doMock('../src/config/db.js', () => ({
      execute: vi.fn(),
      query: vi.fn(),
    }));
    vi.doMock('../src/modules/jobs/jobs.service.js', () => ({
      getPublicJob: vi.fn().mockResolvedValue({
        id: 12,
        title: 'Frontend Engineer',
        companyName: 'Active Corp',
        description: 'Build React, TypeScript and Next.js interfaces with Tailwind CSS.',
        requirements: '3+ years experience in React, TypeScript, accessibility and Core Web Vitals.',
        location: 'Lagos',
      }),
    }));
    vi.doMock('../src/modules/profile/profile.service.js', () => ({
      getFullProfile: vi.fn().mockResolvedValue({
        personal: { firstName: 'Ada', lastName: 'Lovelace', phone: null },
        profile: null,
        education: [],
        experience: [],
        skills: [],
        certifications: [],
        referees: [],
      }),
    }));
    vi.doMock('../src/modules/documents/documents.service.js', () => ({
      getPrimaryCv: vi.fn().mockResolvedValue({
        id: 5,
        file_path: 'cvs/ada.pdf',
        mime_type: 'application/pdf',
      }),
      listByKind: vi.fn().mockResolvedValue([]),
    }));
    vi.doMock('../src/utils/storage.js', () => ({
      getObject: vi.fn().mockResolvedValue(Buffer.from('mock-pdf')),
      writeGeneratedFile: vi.fn(),
      deleteObject: vi.fn(),
    }));
    vi.doMock('../src/utils/documentText.js', () => ({
      extractDocumentText: vi.fn().mockResolvedValue({
        text: 'Frontend Engineer with 5 years of experience in React, TypeScript, Next.js, Tailwind CSS, accessibility, and Core Web Vitals.',
        truncated: false,
        kind: 'pdf',
      }),
    }));

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: 'Strong fit on React and TypeScript.' }, finish_reason: 'stop' }],
        }),
        text: async () => '',
      }),
    );

    const { analyzeJob } = await import('../src/modules/ai/ai.service.js');
    const result = await analyzeJob(7, 12);
    const match = result.match as { score: number; reasons: { experienceMatches: string[] } };

    expect(match.score).toBeGreaterThan(0.5);
    expect(match.reasons.experienceMatches).toContain('5 years of experience');
    expect(result.analysis).toBe('Strong fit on React and TypeScript.');
  });

  it('tailorCv rejects with 400 when candidate has neither uploaded CV nor profile info', async () => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'longcat');
    vi.stubEnv('LLM_API_KEY', 'test-key');
    vi.stubEnv('LLM_BASE_URL', 'https://example.test/v1');
    vi.stubEnv('LLM_MODEL', 'test-model');

    vi.doMock('../src/modules/jobs/jobs.service.js', () => ({
      getPublicJob: vi.fn().mockResolvedValue({
        id: 12,
        title: 'Frontend Engineer',
        companyName: 'Active Corp',
        description: 'Build UI.',
        requirements: null,
        location: null,
      }),
    }));
    vi.doMock('../src/modules/profile/profile.service.js', () => ({
      getFullProfile: vi.fn().mockResolvedValue({
        personal: { firstName: 'Ada', lastName: 'Lovelace', phone: null },
        profile: null,
        education: [],
        experience: [],
        skills: [],
        certifications: [],
        referees: [],
      }),
    }));
    vi.doMock('../src/modules/documents/documents.service.js', () => ({
      getPrimaryCv: vi.fn().mockResolvedValue(null),
      listByKind: vi.fn().mockResolvedValue([]),
    }));

    const { tailorCv } = await import('../src/modules/ai/ai.service.js');
    await expect(tailorCv(7, 12)).rejects.toThrow(/Upload a CV or complete your profile/);
  });
});
