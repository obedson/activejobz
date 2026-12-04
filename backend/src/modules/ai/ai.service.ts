import { z } from 'zod';
import { execute } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateJson, generateText, isLlmConfigured } from '../../utils/llm.js';
import { buildCoverLetterPdf, buildCvPdf, type CvDocumentData } from '../../utils/pdf.js';
import { writeGeneratedFile } from '../../utils/storage.js';
import { computeMatch, type MatchProfile } from '../../utils/match.js';
import { getFullProfile, type SeekerProfile } from '../profile/profile.service.js';
import { getPublicJob } from '../jobs/jobs.service.js';

export const coverLetterSchema = z.object({
  notes: z.string().max(1000).optional(),
  companyName: z.string().max(200).optional(),
  role: z.string().max(200).optional(),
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
  };
}

function assertConfigured(): void {
  if (!isLlmConfigured()) {
    throw new ApiError(
      503,
      'AI features are not configured. Set LLM_PROVIDER, LLM_BASE_URL, LLM_API_KEY and LLM_MODEL.',
    );
  }
}

async function recordGeneratedDocument(
  userId: number,
  kind: 'cv' | 'cover_letter',
  originalName: string,
  buffer: Buffer,
): Promise<Row> {
  const fileName = writeGeneratedFile(buffer, '.pdf');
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
}

export async function analyzeJob(userId: number, jobId: number): Promise<Row> {
  const job = await getPublicJob(jobId);
  const profile = await getFullProfile(userId);
  const match = computeMatch(toMatchProfile(profile), {
    title: String(job.title),
    description: String(job.description),
    requirements: (job.requirements as string | null) ?? null,
    location: (job.location as string | null) ?? null,
  });

  assertConfigured();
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
    '',
    'Give a short, honest assessment of fit: strengths, gaps, and one concrete suggestion. Respond as plain text.',
  ].join('\n');

  const analysis = await generateText(prompt, {
    system: 'You are a pragmatic technical recruiter. Be specific and concise. Do not invent facts about the candidate.',
    maxTokens: 500,
  });

  return { jobId, match, analysis };
}

interface TailoredCvResponse {
  headline: string;
  summary: string;
  skills: string[];
  experience: Array<{ title: string; company?: string; startDate?: string; endDate?: string; description?: string }>;
  education: Array<{ institution: string; degree?: string; fieldOfStudy?: string; startDate?: string; endDate?: string }>;
  certifications: Array<{ name: string; issuingOrganization?: string }>;
}

export async function tailorCv(userId: number, jobId: number): Promise<Row> {
  assertConfigured();
  const job = await getPublicJob(jobId);
  const profile = await getFullProfile(userId);

  const prompt = [
    'You are rewriting a CV so it is tailored to the job below. Use ONLY facts present in the candidate profile. Do not invent employers, degrees, dates or skills.',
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
    }),
    '',
    'Return JSON with exactly these keys: headline, summary, skills (array of strings), experience (array of {title, company, startDate, endDate, description}), education (array of {institution, degree, fieldOfStudy, startDate, endDate}), certifications (array of {name, issuingOrganization}).',
  ].join('\n');

  const tailored = await generateJson<TailoredCvResponse>(prompt, {
    system: 'You are a professional CV writer. Output JSON only.',
    maxTokens: 2500,
  });

  const cvData: CvDocumentData = {
    name: `${profile.personal.firstName} ${profile.personal.lastName}`.trim(),
    headline: tailored.headline || profile.profile?.headline || undefined,
    summary: tailored.summary,
    experience: tailored.experience ?? [],
    education: tailored.education ?? [],
    skills: tailored.skills ?? [],
    certifications: tailored.certifications ?? [],
  };

  const buffer = await buildCvPdf(cvData);
  const document = await recordGeneratedDocument(userId, 'cv', `CV - ${String(job.title)}.pdf`, buffer);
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

  const prompt = [
    'Write a concise, specific cover letter (3-4 short paragraphs) for the candidate below applying to the role described.',
    'Use only facts from the candidate profile. Do not invent achievements. Address the hiring manager generically.',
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
    input.notes ? `Additional notes from the candidate: ${input.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const body = await generateText(prompt, {
    system: 'You are a professional cover letter writer. Plain text only, no subject line, no salutation placeholder.',
    maxTokens: 900,
  });

  const buffer = await buildCoverLetterPdf({
    applicantName: `${profile.personal.firstName} ${profile.personal.lastName}`.trim(),
    role: String(job.title),
    company: String(job.companyName ?? '') || undefined,
    body,
  });

  const document = await recordGeneratedDocument(userId, 'cover_letter', `Cover letter - ${String(job.title)}.pdf`, buffer);
  return { document, body };
}