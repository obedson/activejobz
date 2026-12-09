import { z } from 'zod';
import { execute } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateJson, generateTextWithRetry, isLlmConfigured } from '../../utils/llm.js';
import { computeMatch, type MatchProfile } from '../../utils/match.js';
import { buildCoverLetterPdf, buildCvPdf, type CvDocumentData } from '../../utils/pdf.js';
import { deleteObject, getObject, writeGeneratedFile } from '../../utils/storage.js';
import { getPublicJob } from '../jobs/jobs.service.js';
import { getFullProfile, type SeekerProfile } from '../profile/profile.service.js';
import { getPrimaryCv, listByKind } from '../documents/documents.service.js';
import { extractDocumentText } from '../../utils/documentText.js';

export const coverLetterSchema = z.object({
  notes: z.string().max(1000).optional(),
  companyName: z.string().max(200).optional(),
  role: z.string().max(200).optional(),
});

const tailoredCvSchema = z.object({
  headline: z.string().default(''),
  summary: z.string().default(''),
  skills: z.array(z.string()).default([]),
  experience: z
    .array(
      z.object({
        title: z.string().default('Role'),
        company: z.string().optional(),
        location: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        description: z.string().optional(),
      }),
    )
    .default([]),
  education: z
    .array(
      z.object({
        institution: z.string().default('Institution'),
        degree: z.string().optional(),
        fieldOfStudy: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }),
    )
    .default([]),
  certifications: z
    .array(
      z.object({
        name: z.string().default('Certification'),
        issuingOrganization: z.string().optional(),
      }),
    )
    .default([]),
});

export type TailoredCv = z.infer<typeof tailoredCvSchema>;

const CV_TOP_LEVEL_KEYS = ['headline', 'summary', 'skills', 'experience', 'education', 'certifications'] as const;
const CV_WRAPPER_KEYS = ['cv', 'tailoredCv', 'tailored_cv', 'resume', 'data', 'result'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickFirst(obj: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    if (key in obj && obj[key] !== undefined) {
      return obj[key];
    }
  }
  return undefined;
}

function toOptionalString(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return value;
}

function toRequiredString(value: unknown, fallback: string): unknown {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || fallback;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return value;
}

function toDescriptionString(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  if (Array.isArray(value)) {
    const lines = value
      .map((entry) => {
        if (typeof entry === 'string') return entry.trim();
        if (isPlainObject(entry)) {
          const text = pickFirst(entry, ['text', 'point', 'bullet', 'description']);
          return typeof text === 'string' ? text.trim() : '';
        }
        return '';
      })
      .filter(Boolean)
      .map((line) => (/^[-•*]/.test(line) ? line : `- ${line}`));
    return lines.length > 0 ? lines.join('\n') : undefined;
  }
  return value;
}

function toSkillsArray(value: unknown): unknown {
  if (value === null || value === undefined) return [];
  const rawList: string[] = [];
  if (typeof value === 'string') {
    rawList.push(...value.split(/[,;\n]/));
  } else if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string') {
        rawList.push(item);
      } else if (isPlainObject(item)) {
        const name = pickFirst(item, ['name', 'skill', 'title']);
        if (typeof name === 'string') {
          rawList.push(name);
        } else {
          return value;
        }
      } else {
        return value;
      }
    }
  } else {
    return value;
  }

  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const item of rawList) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(trimmed);
  }
  return deduped;
}

function normalizeSectionArray(value: unknown, mapItem: (item: unknown) => unknown): unknown {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) return value;
  return value
    .filter((item) => item !== null && item !== undefined && (typeof item !== 'string' || item.trim() !== ''))
    .map(mapItem);
}

function unwrapCvObject(raw: unknown): Record<string, unknown> | null {
  if (!isPlainObject(raw)) return null;
  if (CV_TOP_LEVEL_KEYS.some((key) => key in raw)) {
    return raw;
  }
  for (const wrapper of CV_WRAPPER_KEYS) {
    const inner = raw[wrapper];
    if (isPlainObject(inner) && CV_TOP_LEVEL_KEYS.some((key) => key in inner)) {
      return inner;
    }
  }
  return null;
}

function tryParseTailoredCv(
  raw: unknown,
): { ok: true; data: TailoredCv } | { ok: false; issues: unknown } {
  const source = unwrapCvObject(raw);
  if (!source) {
    return { ok: false, issues: [{ message: 'Missing top-level CV fields' }] };
  }

  const normalized = {
    headline: toRequiredString(source.headline, ''),
    summary: toRequiredString(source.summary, ''),
    skills: toSkillsArray(source.skills),
    experience: normalizeSectionArray(source.experience, (item) => {
      if (!isPlainObject(item)) return item;
      return {
        title: toRequiredString(pickFirst(item, ['title', 'role', 'position', 'jobTitle']), 'Role'),
        company: toOptionalString(pickFirst(item, ['company', 'organization', 'employer'])),
        location: toOptionalString(item.location),
        startDate: toOptionalString(pickFirst(item, ['startDate', 'start_date', 'from'])),
        endDate: toOptionalString(pickFirst(item, ['endDate', 'end_date', 'to'])),
        description: toDescriptionString(
          pickFirst(item, ['description', 'responsibilities', 'highlights', 'bullets', 'achievements']),
        ),
      };
    }),
    education: normalizeSectionArray(source.education, (item) => {
      if (!isPlainObject(item)) return item;
      return {
        institution: toRequiredString(pickFirst(item, ['institution', 'school', 'university']), 'Institution'),
        degree: toOptionalString(item.degree),
        fieldOfStudy: toOptionalString(pickFirst(item, ['fieldOfStudy', 'field_of_study', 'major'])),
        startDate: toOptionalString(pickFirst(item, ['startDate', 'start_date', 'from'])),
        endDate: toOptionalString(pickFirst(item, ['endDate', 'end_date', 'to', 'graduationYear'])),
      };
    }),
    certifications: normalizeSectionArray(source.certifications, (item) => {
      if (typeof item === 'string') {
        return { name: item.trim() };
      }
      if (!isPlainObject(item)) return item;
      return {
        name: toRequiredString(pickFirst(item, ['name', 'title']), 'Certification'),
        issuingOrganization: toOptionalString(
          pickFirst(item, ['issuingOrganization', 'issuing_organization', 'issuer', 'organization']),
        ),
      };
    }),
  };

  const parsed = tailoredCvSchema.safeParse(normalized);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues };
  }

  const hasContent =
    Boolean(parsed.data.summary) ||
    parsed.data.skills.length > 0 ||
    parsed.data.experience.length > 0 ||
    parsed.data.education.length > 0 ||
    parsed.data.certifications.length > 0;
  if (!hasContent) {
    return { ok: false, issues: [{ message: 'Tailored CV contained no substantive sections' }] };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Normalizes LLM output variations (nulls, bullet arrays, string certifications,
 * wrapper keys) and validates against the CV PDF schema.
 */
export function parseTailoredCv(raw: unknown): TailoredCv {
  const result = tryParseTailoredCv(raw);
  if (!result.ok) {
    console.warn('[ai.tailorCv] Invalid tailored CV payload:', JSON.stringify(result.issues));
    throw new ApiError(502, 'AI response did not match the expected CV structure');
  }
  return result.data;
}

type Row = Record<string, unknown>;

function toMatchProfile(profile: SeekerProfile, cvText?: string | null): MatchProfile {
  const details = profile.profile;
  return {
    skills: profile.skills.map((skill) => String(skill.name)),
    yearsExperience: details?.yearsExperience ?? null,
    headline: details?.headline ?? null,
    summary: details?.summary ?? null,
    location: details?.location ?? null,
    certifications: profile.certifications.map((cert) =>
      [cert.name, cert.issuing_organization].filter(Boolean).join(' '),
    ),
    education: profile.education.map((entry) => ({
      institution: entry.institution ? String(entry.institution) : null,
      fieldOfStudy: entry.field_of_study ? String(entry.field_of_study) : null,
      degree: entry.degree ? String(entry.degree) : null,
    })),
    cvText: cvText || null,
  };
}

async function getCertificateContext(userId: number): Promise<string> {
  try {
    const docs = await listByKind(userId, 'certificate');
    const parts: string[] = [];
    for (const doc of docs.slice(0, 5)) {
      try {
        const buffer = await getObject(String(doc.file_path));
        const { text } = await extractDocumentText(buffer, String(doc.mime_type));
        if (text) parts.push(text);
      } catch {
        // Skip unreadable certificate files.
      }
    }
    if (parts.length === 0) return '';
    const joined = parts.join('\n\n---\n\n').slice(0, 20000);
    return `\nCandidate certificates (uploaded, extracted text):\n${joined}`;
  } catch {
    return '';
  }
}

async function getPrimaryCvData(userId: number): Promise<{ text: string; contextBlock: string }> {
  try {
    const cv = await getPrimaryCv(userId);
    if (!cv) return { text: '', contextBlock: '' };
    const buffer = await getObject(String(cv.file_path));
    const { text, truncated } = await extractDocumentText(buffer, String(cv.mime_type));
    if (!text) return { text: '', contextBlock: '' };
    const notice = truncated ? '\n[CV text truncated to the first 20,000 characters]' : '';
    return {
      text,
      contextBlock: `\nCandidate CV (uploaded, extracted text):\n${text}${notice}`,
    };
  } catch {
    return { text: '', contextBlock: '' };
  }
}

function hasCandidateContext(profile: SeekerProfile, cvText: string, certContext: string): boolean {
  return Boolean(
    cvText ||
      certContext ||
      profile.profile?.headline ||
      profile.profile?.summary ||
      profile.experience.length > 0 ||
      profile.education.length > 0 ||
      profile.skills.length > 0 ||
      profile.certifications.length > 0,
  );
}

function assertConfigured(): void {
  if (!isLlmConfigured()) {
    throw new ApiError(
      503,
      'AI features are not configured. Set LLM_PROVIDER, LLM_BASE_URL, LLM_API_KEY and LLM_MODEL.',
    );
  }
}

function sanitizePdfTitle(raw: string): string {
  return raw.replace(/[/\\:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Role';
}

async function recordGeneratedDocument(
  userId: number,
  kind: 'cv' | 'cover_letter',
  originalName: string,
  buffer: Buffer,
): Promise<Row> {
  const key = await writeGeneratedFile(buffer, '.pdf', userId);
  try {
    const result = await execute(
      'INSERT INTO documents (user_id, kind, file_name, file_path, file_size, mime_type) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, kind, originalName, key, buffer.length, 'application/pdf'],
    );
    return {
      id: Number(result.insertId),
      kind,
      fileName: originalName,
      fileSize: buffer.length,
      mimeType: 'application/pdf',
    };
  } catch (error) {
    await deleteObject(key).catch(() => {});
    throw error;
  }
}

export async function analyzeJob(userId: number, jobId: number): Promise<Row> {
  assertConfigured();
  const job = await getPublicJob(jobId);
  const profile = await getFullProfile(userId);
  const [cv, certContext] = await Promise.all([
    getPrimaryCvData(userId),
    getCertificateContext(userId),
  ]);
  const match = computeMatch(toMatchProfile(profile, cv.text), {
    title: String(job.title),
    description: String(job.description),
    requirements: (job.requirements as string | null) ?? null,
    location: (job.location as string | null) ?? null,
  });

  const prompt = [
    `Job title: ${job.title}`,
    `Company: ${String(job.companyName ?? '')}`,
    `Location: ${String(job.location ?? 'Not specified')}`,
    `Description: ${job.description}`,
    `Requirements: ${String(job.requirements ?? 'Not specified')}`,
    '',
    `Candidate headline: ${profile.profile?.headline ?? 'Not set'}`,
    `Candidate summary: ${profile.profile?.summary ?? 'Not set'}`,
    `Candidate skills: ${profile.skills.map((skill) => skill.name).join(', ') || 'None listed'}`,
    `Candidate experience entries: ${profile.experience.length}`,
    cv.contextBlock,
    certContext,
    '',
    'Give a short, honest assessment of fit (under 200 words): strengths, gaps, and one concrete suggestion. Respond as plain text. Prefer facts from the uploaded CV when present and fill gaps from the profile.',
  ].join('\n');

  const analysis = await generateTextWithRetry(prompt, {
    system: 'You are a pragmatic technical recruiter. Be specific and concise. Do not invent facts about the candidate.',
    maxTokens: 1500,
  });

  return { jobId, match, analysis };
}

export async function tailorCv(userId: number, jobId: number): Promise<Row> {
  assertConfigured();
  const job = await getPublicJob(jobId);
  const profile = await getFullProfile(userId);
  const [cv, certContext] = await Promise.all([
    getPrimaryCvData(userId),
    getCertificateContext(userId),
  ]);

  if (!hasCandidateContext(profile, cv.text, certContext)) {
    throw ApiError.badRequest('Upload a CV or complete your profile before tailoring your CV.');
  }

  const prompt = [
    'You are rewriting a CV so it is tailored to the job below and passes ATS screening. Use ONLY facts present in the candidate profile, uploaded CV, or uploaded certificates. Do not invent employers, degrees, dates or skills.',
    'Prioritize the uploaded CV text as the source of truth; fill any gaps from the structured profile.',
    '',
    `Job title: ${job.title}`,
    `Company: ${String(job.companyName ?? '')}`,
    `Description: ${job.description}`,
    `Requirements: ${String(job.requirements ?? 'Not specified')}`,
    '',
    'Candidate profile (JSON):',
    JSON.stringify({
      headline: profile.profile?.headline ?? '',
      summary: profile.profile?.summary ?? '',
      experience: profile.experience,
      education: profile.education,
      skills: profile.skills,
      certifications: profile.certifications,
      referees: profile.referees,
    }),
    cv.contextBlock,
    certContext,
    '',
    'Output a single JSON object (not wrapped in another key) with these top-level keys:',
    '- headline: string (concise target role headline)',
    '- summary: string (2-4 sentence tailored professional summary)',
    '- skills: string[] (relevant skills as plain strings)',
    '- experience: array of { title: string, company?: string, location?: string, startDate?: string, endDate?: string, description?: string } (use concise newline-separated "- " bullets in description)',
    '- education: array of { institution: string, degree?: string, fieldOfStudy?: string, startDate?: string, endDate?: string }',
    '- certifications: array of { name: string, issuingOrganization?: string }',
    'Never use null for strings or arrays; omit optional fields if unknown or use [] for empty arrays.',
  ].join('\n');

  const llmOptions = {
    system: 'You are a professional CV writer. Output a single valid JSON object only.',
    maxTokens: 3500,
    temperature: 0.3,
  };

  const rawTailored = await generateJson<unknown>(prompt, llmOptions);
  const firstAttempt = tryParseTailoredCv(rawTailored);
  let tailored: TailoredCv;

  if (firstAttempt.ok) {
    tailored = firstAttempt.data;
  } else {
    const repairPrompt = [
      prompt,
      '',
      `Previous output did not match the schema (${JSON.stringify(firstAttempt.issues).slice(0, 400)}). Return ONLY the exact top-level JSON object with keys headline, summary, skills, experience, education, certifications and no null values.`,
    ].join('\n');
    const retryRaw = await generateJson<unknown>(repairPrompt, llmOptions, 1);
    tailored = parseTailoredCv(retryRaw);
  }

  const cvData: CvDocumentData = {
    name: `${profile.personal.firstName} ${profile.personal.lastName}`.trim(),
    headline: tailored.headline || profile.profile?.headline || undefined,
    phone: profile.personal.phone || undefined,
    location: profile.profile?.location || undefined,
    website: profile.profile?.websiteUrl || profile.profile?.linkedinUrl || undefined,
    summary: tailored.summary,
    experience: tailored.experience,
    education: tailored.education,
    skills: tailored.skills,
    certifications: tailored.certifications,
  };

  const buffer = await buildCvPdf(cvData);
  const safeTitle = sanitizePdfTitle(String(job.title));
  const document = await recordGeneratedDocument(userId, 'cv', `CV - ${safeTitle}.pdf`, buffer);
  return { document, content: tailored };
}

export async function generateCoverLetter(
  userId: number,
  jobId: number,
  input: { notes?: string; companyName?: string; role?: string },
): Promise<Row> {
  assertConfigured();
  const job = await getPublicJob(jobId);
  const profile = await getFullProfile(userId);
  const [cv, certContext] = await Promise.all([
    getPrimaryCvData(userId),
    getCertificateContext(userId),
  ]);
  const cvContext = cv.contextBlock;

  const prompt = [
    'Write a concise, specific cover letter (3-4 short paragraphs) for the candidate below applying to the role described.',
    'Use only facts from the candidate CV and profile. Do not invent achievements. Address the hiring manager generically.',
    'Draw on education and certifications where they strengthen the case.',
    '',
    `Role: ${input.role || String(job.title)}`,
    `Company: ${input.companyName || String(job.companyName ?? 'the company')}`,
    `Job description: ${job.description}`,
    `Requirements: ${String(job.requirements ?? 'Not specified')}`,
    '',
    `Candidate name: ${profile.personal.firstName} ${profile.personal.lastName}`,
    `Headline: ${profile.profile?.headline ?? 'Not set'}`,
    `Summary: ${profile.profile?.summary ?? 'Not set'}`,
    `Skills: ${profile.skills.map((skill) => skill.name).join(', ') || 'None listed'}`,
    `Experience: ${JSON.stringify(profile.experience)}`,
    `Education: ${JSON.stringify(profile.education)}`,
    `Certifications: ${JSON.stringify(profile.certifications)}`,
    cvContext,
    certContext,
    input.notes ? `Additional notes from the candidate: ${input.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const body = await generateTextWithRetry(prompt, {
    system: 'You are a professional cover letter writer. Plain text only, no subject line, no salutation placeholder. Prefer facts from the uploaded CV when present and fill gaps from the profile.',
    maxTokens: 1200,
  });

  const trimmedBody = body.trim();
  if (!trimmedBody) {
    throw new ApiError(502, 'AI returned an empty cover letter. Please try again.');
  }

  const buffer = await buildCoverLetterPdf({
    applicantName: `${profile.personal.firstName} ${profile.personal.lastName}`.trim(),
    role: String(job.title),
    company: String(job.companyName ?? '') || undefined,
    body: trimmedBody,
  });

  const safeTitle = sanitizePdfTitle(String(job.title));
  const document = await recordGeneratedDocument(userId, 'cover_letter', `Cover letter - ${safeTitle}.pdf`, buffer);
  return { document, body };
}
