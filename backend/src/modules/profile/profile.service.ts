import { execute, query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import type {
  CertificationInput,
  CertificationUpdateInput,
  EducationInput,
  EducationUpdateInput,
  ExperienceInput,
  ExperienceUpdateInput,
  PersonalInfoInput,
  RefereeInput,
  RefereeUpdateInput,
  SkillInput,
  SkillUpdateInput,
} from './profile.schemas.js';

type Row = Record<string, unknown>;

const TABLES = {
  education: 'education',
  experience: 'experience',
  skills: 'skills',
  certifications: 'certifications',
  referees: 'referees',
} as const;

type SectionKind = keyof typeof TABLES;

function parseList(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value as string[];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normaliseSection(kind: SectionKind, row: Row): Row {
  if (kind === 'experience') {
    return { ...row, achievements: parseList(row.achievements) };
  }
  return row;
}

export interface SeekerProfileDetails {
  headline: string | null;
  summary: string | null;
  location: string | null;
  city: string | null;
  country: string | null;
  postalCode: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
  learningPlatform: string | null;
  learningProfileUrl: string | null;
  yearsExperience: number | null;
  currentTitle: string | null;
  primaryDocumentId: number | null;
}

export interface SeekerProfile {
  personal: { firstName: string; lastName: string; phone: string | null };
  profile: SeekerProfileDetails | null;
  education: Row[];
  experience: Row[];
  skills: Row[];
  certifications: Row[];
  referees: Row[];
}

export async function getFullProfile(userId: number): Promise<SeekerProfile> {
  const userRows = await query<Row>('SELECT first_name, last_name, phone FROM users WHERE id = ?', [userId]);
  const user = userRows[0];
  if (!user) throw ApiError.notFound('User not found');

  const profileRows = await query<Row>('SELECT * FROM job_seeker_profiles WHERE user_id = ?', [userId]);
  const profile = profileRows[0] ?? null;

  const [education, experience, skills, certifications, referees] = await Promise.all([
    query<Row>('SELECT * FROM education WHERE user_id = ? ORDER BY sort_order, start_date DESC', [userId]),
    query<Row>('SELECT * FROM experience WHERE user_id = ? ORDER BY sort_order, start_date DESC', [userId]),
    query<Row>('SELECT * FROM skills WHERE user_id = ? ORDER BY name', [userId]),
    query<Row>('SELECT * FROM certifications WHERE user_id = ? ORDER BY issue_date DESC', [userId]),
    query<Row>('SELECT * FROM referees WHERE user_id = ? ORDER BY name', [userId]),
  ]);

  return {
    personal: {
      firstName: String(user.first_name),
      lastName: String(user.last_name),
      phone: (user.phone as string | null) ?? null,
    },
    profile: profile
      ? {
          headline: (profile.headline as string | null) ?? null,
          summary: (profile.summary as string | null) ?? null,
          location: (profile.location as string | null) ?? null,
          city: (profile.city as string | null) ?? null,
          country: (profile.country as string | null) ?? null,
          postalCode: (profile.postal_code as string | null) ?? null,
          linkedinUrl: (profile.linkedin_url as string | null) ?? null,
          websiteUrl: (profile.website_url as string | null) ?? null,
          learningPlatform: (profile.learning_platform as string | null) ?? null,
          learningProfileUrl: (profile.learning_profile_url as string | null) ?? null,
          yearsExperience: profile.years_experience == null ? null : Number(profile.years_experience),
          currentTitle: (profile.current_title as string | null) ?? null,
          primaryDocumentId: profile.primary_document_id == null ? null : Number(profile.primary_document_id),
        }
      : null,
    education,
    experience: experience.map((row) => normaliseSection('experience', row)),
    skills,
    certifications,
    referees,
  };
}

export async function updatePersonalInfo(userId: number, input: PersonalInfoInput): Promise<SeekerProfile> {
  await execute(
    `UPDATE job_seeker_profiles SET
       headline = ?, summary = ?, location = ?, city = ?, country = ?, postal_code = ?,
       linkedin_url = ?, website_url = ?, learning_platform = ?, learning_profile_url = ?,
       years_experience = ?, current_title = ?
     WHERE user_id = ?`,
    [
      input.headline ?? null,
      input.summary ?? null,
      input.location ?? null,
      input.city ?? null,
      input.country ?? null,
      input.postalCode ?? null,
      input.linkedinUrl || null,
      input.websiteUrl || null,
      input.learningPlatform || null,
      input.learningProfileUrl || null,
      input.yearsExperience ?? null,
      input.currentTitle ?? null,
      userId,
    ],
  );

  await execute('UPDATE users SET first_name = ?, last_name = ?, phone = ? WHERE id = ?', [
    input.firstName,
    input.lastName,
    input.phone ?? null,
    userId,
  ]);

  return getFullProfile(userId);
}

async function getOwnedRow(kind: SectionKind, id: number, userId: number): Promise<Row> {
  const rows = await query<Row>(`SELECT * FROM ${TABLES[kind]} WHERE id = ? AND user_id = ?`, [id, userId]);
  if (!rows[0]) throw ApiError.notFound('Record not found');
  return normaliseSection(kind, rows[0]);
}

async function insertRow(table: string, columns: string[], values: unknown[]): Promise<number> {
  const placeholders = columns.map(() => '?').join(', ');
  const result = await execute(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, values);
  return Number(result.insertId);
}

async function patchOwnedRow(
  kind: SectionKind,
  id: number,
  userId: number,
  input: Record<string, unknown>,
  columnMap: Record<string, { column: string; transform?: (v: unknown) => unknown }>,
): Promise<Row> {
  await getOwnedRow(kind, id, userId);

  const assignments: string[] = [];
  const values: unknown[] = [];

  for (const [key, spec] of Object.entries(columnMap)) {
    if (input[key] !== undefined) {
      assignments.push(`${spec.column} = ?`);
      values.push(spec.transform ? spec.transform(input[key]) : input[key]);
    }
  }

  if (assignments.length > 0) {
    await execute(`UPDATE ${TABLES[kind]} SET ${assignments.join(', ')} WHERE id = ? AND user_id = ?`, [
      ...values,
      id,
      userId,
    ]);
  }

  return getOwnedRow(kind, id, userId);
}

async function deleteOwnedRow(kind: SectionKind, id: number, userId: number): Promise<void> {
  await getOwnedRow(kind, id, userId);
  await execute(`DELETE FROM ${TABLES[kind]} WHERE id = ? AND user_id = ?`, [id, userId]);
}

const EDUCATION_MAP = {
  institution: { column: 'institution' },
  degree: { column: 'degree', transform: (v: unknown) => v ?? null },
  fieldOfStudy: { column: 'field_of_study', transform: (v: unknown) => v ?? null },
  startDate: { column: 'start_date', transform: (v: unknown) => v ?? null },
  endDate: { column: 'end_date', transform: (v: unknown) => v ?? null },
  currentlyEnrolled: { column: 'currently_enrolled', transform: (v: unknown) => (v ? 1 : 0) },
  gpa: { column: 'gpa', transform: (v: unknown) => v ?? null },
  description: { column: 'description', transform: (v: unknown) => v ?? null },
  sortOrder: { column: 'sort_order', transform: (v: unknown) => v ?? 0 },
};

const EXPERIENCE_MAP = {
  title: { column: 'title' },
  company: { column: 'company', transform: (v: unknown) => v ?? null },
  location: { column: 'location', transform: (v: unknown) => v ?? null },
  startDate: { column: 'start_date', transform: (v: unknown) => v ?? null },
  endDate: { column: 'end_date', transform: (v: unknown) => v ?? null },
  currentlyEmployed: { column: 'currently_employed', transform: (v: unknown) => (v ? 1 : 0) },
  achievements: { column: 'achievements', transform: (v: unknown) => JSON.stringify(v ?? []) },
  description: { column: 'description', transform: (v: unknown) => v ?? null },
  sortOrder: { column: 'sort_order', transform: (v: unknown) => v ?? 0 },
};

const SKILL_MAP = {
  name: { column: 'name' },
  level: { column: 'level', transform: (v: unknown) => v ?? null },
  category: { column: 'category', transform: (v: unknown) => v ?? null },
  yearsExperience: { column: 'years_experience', transform: (v: unknown) => v ?? null },
  context: { column: 'context', transform: (v: unknown) => v ?? null },
};

const CERTIFICATION_MAP = {
  name: { column: 'name' },
  issuingOrganization: { column: 'issuing_organization', transform: (v: unknown) => v ?? null },
  issueDate: { column: 'issue_date', transform: (v: unknown) => v ?? null },
  expirationDate: { column: 'expiration_date', transform: (v: unknown) => v ?? null },
  credentialId: { column: 'credential_id', transform: (v: unknown) => v ?? null },
  credentialUrl: { column: 'credential_url', transform: (v: unknown) => (v ? v : null) },
  credentialSource: { column: 'credential_source', transform: (v: unknown) => v ?? null },
  verificationStatus: { column: 'verification_status', transform: (v: unknown) => v ?? null },
};

const REFEREE_MAP = {
  name: { column: 'name' },
  title: { column: 'title', transform: (v: unknown) => v ?? null },
  company: { column: 'company', transform: (v: unknown) => v ?? null },
  email: { column: 'email', transform: (v: unknown) => v ?? null },
  phone: { column: 'phone', transform: (v: unknown) => v ?? null },
  relationship: { column: 'relationship', transform: (v: unknown) => v ?? null },
};

export async function addEducation(userId: number, input: EducationInput): Promise<Row> {
  const id = await insertRow(
    TABLES.education,
    [
      'user_id', 'institution', 'degree', 'field_of_study', 'start_date', 'end_date',
      'currently_enrolled', 'gpa', 'description', 'sort_order',
    ],
    [
      userId, input.institution, input.degree ?? null, input.fieldOfStudy ?? null,
      input.startDate ?? null, input.endDate ?? null, input.currentlyEnrolled ? 1 : 0,
      input.gpa ?? null, input.description ?? null, input.sortOrder ?? 0,
    ],
  );
  return getOwnedRow('education', id, userId);
}

export async function updateEducation(userId: number, id: number, input: EducationUpdateInput): Promise<Row> {
  return patchOwnedRow('education', id, userId, input, EDUCATION_MAP);
}

export async function deleteEducation(userId: number, id: number): Promise<void> {
  return deleteOwnedRow('education', id, userId);
}

export async function addExperience(userId: number, input: ExperienceInput): Promise<Row> {
  const id = await insertRow(
    TABLES.experience,
    [
      'user_id', 'title', 'company', 'location', 'start_date', 'end_date',
      'currently_employed', 'achievements', 'description', 'sort_order',
    ],
    [
      userId, input.title, input.company ?? null, input.location ?? null,
      input.startDate ?? null, input.endDate ?? null, input.currentlyEmployed ? 1 : 0,
      JSON.stringify(input.achievements ?? []), input.description ?? null, input.sortOrder ?? 0,
    ],
  );
  return getOwnedRow('experience', id, userId);
}

export async function updateExperience(userId: number, id: number, input: ExperienceUpdateInput): Promise<Row> {
  return patchOwnedRow('experience', id, userId, input, EXPERIENCE_MAP);
}

export async function deleteExperience(userId: number, id: number): Promise<void> {
  return deleteOwnedRow('experience', id, userId);
}

export async function addSkill(userId: number, input: SkillInput): Promise<Row> {
  const id = await insertRow(
    TABLES.skills,
    ['user_id', 'name', 'level', 'category', 'years_experience', 'context'],
    [userId, input.name, input.level ?? null, input.category ?? null, input.yearsExperience ?? null, input.context ?? null],
  );
  return getOwnedRow('skills', id, userId);
}

export async function updateSkill(userId: number, id: number, input: SkillUpdateInput): Promise<Row> {
  return patchOwnedRow('skills', id, userId, input, SKILL_MAP);
}

export async function deleteSkill(userId: number, id: number): Promise<void> {
  return deleteOwnedRow('skills', id, userId);
}

export async function addCertification(userId: number, input: CertificationInput): Promise<Row> {
  const id = await insertRow(
    TABLES.certifications,
    [
      'user_id', 'name', 'issuing_organization', 'issue_date', 'expiration_date',
      'credential_id', 'credential_url', 'credential_source', 'verification_status', 'verified_at',
    ],
    [
      userId, input.name, input.issuingOrganization ?? null, input.issueDate ?? null,
      input.expirationDate ?? null, input.credentialId ?? null, input.credentialUrl || null,
      input.credentialSource ?? null,
      input.verificationStatus ?? null,
      input.verificationStatus ? new Date() : null,
    ],
  );
  return getOwnedRow('certifications', id, userId);
}

export async function updateCertification(userId: number, id: number, input: CertificationUpdateInput): Promise<Row> {
  return patchOwnedRow('certifications', id, userId, input, CERTIFICATION_MAP);
}

export async function deleteCertification(userId: number, id: number): Promise<void> {
  return deleteOwnedRow('certifications', id, userId);
}

export async function addReferee(userId: number, input: RefereeInput): Promise<Row> {
  const id = await insertRow(
    TABLES.referees,
    ['user_id', 'name', 'title', 'company', 'email', 'phone', 'relationship'],
    [userId, input.name, input.title ?? null, input.company ?? null, input.email ?? null, input.phone ?? null, input.relationship ?? null],
  );
  return getOwnedRow('referees', id, userId);
}

export async function updateReferee(userId: number, id: number, input: RefereeUpdateInput): Promise<Row> {
  return patchOwnedRow('referees', id, userId, input, REFEREE_MAP);
}

export async function deleteReferee(userId: number, id: number): Promise<void> {
  return deleteOwnedRow('referees', id, userId);
}

export async function getProfileCompleteness(userId: number): Promise<{ percentage: number; missing: string[] }> {
  const profile = await getFullProfile(userId);
  const missing: string[] = [];

  if (!profile.personal.firstName || !profile.personal.lastName) missing.push('name');
  if (!profile.profile?.headline) missing.push('headline');
  if (!profile.profile?.summary) missing.push('summary');
  if (profile.education.length === 0) missing.push('education');
  if (profile.experience.length === 0) missing.push('experience');
  if (profile.skills.length === 0) missing.push('skills');

  const total = 7;
  const percentage = Math.round(((total - missing.length) / total) * 100);
  return { percentage, missing };
}
