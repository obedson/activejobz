import { z } from 'zod';
import { execute } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateJson, generateTextWithRetry, isLlmConfigured } from '../../utils/llm.js';
import { computeMatch, type MatchProfile } from '../../utils/match.js';
import { buildCoverLetterPdf, buildCvPdf, type CvDocumentData } from '../../utils/pdf.js';
import { deleteStoredFile, writeGeneratedFile } from '../../utils/storage.js';
import { getPublicJob } from '../jobs/jobs.service.js';
import { getFullProfile, type SeekerProfile } from '../profile/profile.service.js';
import { getPrimaryCv, listByKind } from '../documents/documents.service.js';
import { readStoredFile } from '../../utils/storage.js';
import { extractDocumentText } from '../../utils/documentText.js';

export const coverLetterSchema = z.object({
  notes: z.string().max(1000).optional(),
  companyName: z.string().max(200).optional(),
  role: z.string().max(200).optional(),
});

const tailoredCvSchema = z.object({
  headline: z.string().optional().default(''),
  summary: z.string().optional().default(''),
  skills: z.array(z.string()).optional().default([]),
  experience: z
    .array(
      z.object({
        title: z.string().default('Role'),
        company: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        description: z.string().optional(),
      }),
    )
    .optional()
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
    .optional()
    .default([]),
  certifications: z
    .array(
      z.object({
        name: z.string().default('Certification'),
        issuingOrganization: z.string().optional(),
      }),
    )
    .optional()
    .default([]),
});

type Row = Record<string, unknown>;

function toMatchProfile(profile: SeekerProfile): MatchProfile {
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
  };
}

async function getCertificateContext(userId: number): Promise<string> {
  try {
    const docs = await listByKind(userId, 'certificate');
    const parts: string[] = [];
    for (const doc of docs.slice(0, 5)) {
      try {
        const buffer = readStoredFile(String(doc.file_path));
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

async function getPrimaryCvContext(userId: number): Promise<string> {
  try {
    const cv = await getPrimaryCv(userId);
    if (!cv) return '';
    const buffer = readStoredFile(String(cv.file_path));
    const { text, truncated } = await extractDocumentText(buffer, String(cv.mime_type));
    if (!text) return '';
    const notice = truncated ? '\n[CV text truncated to the first 20,000 characters]' : '';
    return `\nCandidate CV (uploaded, extracted text): \n${text}${notice}`;
  } catch {
    return '';
  }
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
  const fileName = writeGeneratedFile(buffer, '.pdf');
  try {
    const result = await execute(
      'INSERT INTO documents (user_id, kind, file_name, file_path, file_size, mime_type) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, kind, originalName, fileName, buffer.length, 'application/pdf'],
    );
    return {
      id: Number(result.insertId),
      kind,
      fileName: originalName,
      fileSize: buffer.length,
      mimeType: 'application/pdf',
    };
  } catch (error) {
    deleteStoredFile(fileName);
    throw error;
  }
}

export async function analyzeJob(userId: number, jobId: number): Promise<Row> {
  assertConfigured();
  const job = await getPublicJob(jobId);
  const profile = await getFullProfile(userId);
  const cvContext = await getPrimaryCvContext(userId);
  const certContext = await getCertificateContext(userId);
  const match = computeMatch(toMatchProfile(profile), {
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
    cvContext,
    certContext,
    '',
    'Give a short, honest assessment of fit: strengths, gaps, and one concrete suggestion. Respond as plain text. Prefer facts from the uploaded CV when present and fill gaps from the profile.',
  ].join('\n');

  const analysis = await generateTextWithRetry(prompt, {
    system: 'You are a pragmatic technical recruiter. Be specific and concise. Do not invent facts about the candidate.',
    maxTokens: 500,
  });

  return { jobId, match, analysis };
}

export async function tailorCv(userId: number, jobId: number): Promise<Row> {
  assertConfigured();
  const job = await getPublicJob(jobId);
  const profile = await getFullProfile(userId);
  const cvContext = await getPrimaryCvContext(userId);
  const certContext = await getCertificateContext(userId);

  const prompt = [
    'You are rewriting a CV so it is tailored to the job below and passes ATS screening. Use ONLY facts present in the candidate profile or the uploaded CV. Do not invent employers, degrees, dates or skills.',
    'Prioritize the uploaded CV text as the source of truth; fill any gaps from the structured profile.',
    '',
    `Job title: ${job.title}`,
    `Company: ${String(job.companyName ?? '')}`,
    `Description: ${job.description}`,
    `Requirements: ${String(job.requirements ?? 'Not specified')}`,
    '',
    'Candidate profile (JSON):',
    JSON.stringify({
      headline: profile.profile?.headline ?? null,
      summary: profile.profile?.summary ?? null,
      experience: profile.experience,
      education: profile.education,
      skills: profile.skills,
      certifications: profile.certifications,
      referees: profile.referees,
    }),
    cvContext,
    certContext,
    '',
    'Return JSON with exactly these keys: headline, summary, skills (array of strings), experience (array of {title, company, startDate, endDate, description}), education (array of {institution, degree, fieldOfStudy, startDate, endDate}), certifications (array of {name, issuingOrganization}).',
  ].join('\n');

  const rawTailored = await generateJson<unknown>(prompt, {
    system: 'You are a professional CV writer. Output JSON only.',
    maxTokens: 2500,
  });

  const parsed = tailoredCvSchema.safeParse(rawTailored);
  if (!parsed.success) {
    throw new ApiError(502, 'AI response did not match the expected CV structure');
  }
  const tailored = parsed.data;

  const cvData: CvDocumentData = {
    name: `${profile.personal.firstName} ${profile.personal.lastName}`.trim(),
    headline: tailored.headline || profile.profile?.headline || undefined,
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
  const cvContext = await getPrimaryCvContext(userId);
  const certContext = await getCertificateContext(userId);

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
