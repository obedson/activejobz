import { execute, query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import type {
  CertificationInput,
  EducationInput,
  ExperienceInput,
  PersonalInfoInput,
  RefereeInput,
  SkillInput,
} from './profile.schemas.js';

type Row = Record<string, unknown>;

const TABLES = {
  education: 'education',
  experience: 'experience',
  skills: 'skills',
  certifications: 'certifications',
  referees: 'referees',
} as const;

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

function normaliseSection(kind: keyof typeof TABLES, row: Row): Row {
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
       linkedin_url = ?, website_url = ?, years_experience = ?, current_title = ?
     WHERE user_id = ?`,
    [
      input.headline ?? null,
      input.summary ?? null,
      input.location ?? null,
      input.city ?? null,
      input.country ?? null,
      input.postalCode ?? null,
      input.linkedinUrl ?? null,
      input.websiteUrl ?? null,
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

async function getOwnedRow(kind: keyof typeof TABLES, id: number, userId: number): Promise<Row> {
  const rows = await query<Row>(`SELECT * FROM ${TABLES[kind]} WHERE id = ? AND user_id = ?`, [id, userId]);
  if (!rows[0]) throw ApiError.notFound('Record not found');
  return rows[0];
}

async function insertRow(table: string, columns: string[], values: unknown[]): Promise<number> {
  const placeholders = columns.map(() => '?').join(', ');
  const result = await execute(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, values);
  return Number(result.insertId);
}

async function updateRow(table: string, id: number, columns: string[], values: unknown[]): Promise<void> {
  const assignments = columns.map((column) => `${column} = ?`).join(', ');
  await execute(`UPDATE ${table} SET ${assignments} WHERE id = ?`, [...values, id]);
}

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

export async function updateEducation(userId: number, id: number, input: EducationInput): Promise<Row> {
  await getOwnedRow('education', id, userId);
  await updateRow(
    TABLES.education,
    id,
    [
      'institution', 'degree', 'field_of_study', 'start_date', 'end_date',
      'currently_enrolled', 'gpa', 'description', 'sort_order',
    ],
    [
      input.institution, input.degree ?? null, input.fieldOfStudy ?? null,
      input.startDate ?? null, input.endDate ?? null, input.currentlyEnrolled ? 1 : 0,
      input.gpa ?? null, input.description ?? null, input.sortOrder ?? 0,
    ],
  );
  return getOwnedRow('education', id, userId);
}

export async function deleteEducation(userId: number, id: number): Promise<void> {
  await getOwnedRow('education', id, userId);
  await execute(`DELETE FROM ${TABLES.education} WHERE id = ?`, [id]);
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

export async function updateExperience(userId: number, id: number, input: ExperienceInput): Promise<Row> {
  await getOwnedRow('experience', id, userId);
  await updateRow(
    TABLES.experience,
    id,
    [
      'title', 'company', 'location', 'start_date', 'end_date',
      'currently_employed', 'achievements', 'description', 'sort_order',
    ],
    [
      input.title, input.company ?? null, input.location ?? null,
      input.startDate ?? null, input.endDate ?? null, input.currentlyEmployed ? 1 : 0,
      JSON.stringify(input.achievements ?? []), input.description ?? null, input.sortOrder ?? 0,
    ],
  );
  return getOwnedRow('experience', id, userId);
}

export async function deleteExperience(userId: number, id: number): Promise<void> {
  await getOwnedRow('experience', id, userId);
  await execute(`DELETE FROM ${TABLES.experience} WHERE id = ?`, [id]);
}

export async function addSkill(userId: number, input: SkillInput): Promise<Row> {
  const id = await insertRow(
    TABLES.skills,
    ['user_id', 'name', 'level', 'category', 'years_experience', 'context'],
    [userId, input.name, input.level ?? null, input.category ?? null, input.yearsExperience ?? null, input.context ?? null],
  );
  return getOwnedRow('skills', id, userId);
}

export async function updateSkill(userId: number, id: number, input: SkillInput): Promise<Row> {
  await getOwnedRow('skills', id, userId);
  await updateRow(
    TABLES.skills,
    id,
    ['name', 'level', 'category', 'years_experience', 'context'],
    [input.name, input.level ?? null, input.category ?? null, input.yearsExperience ?? null, input.context ?? null],
  );
  return getOwnedRow('skills', id, userId);
}

export async function deleteSkill(userId: number, id: number): Promise<void> {
  await getOwnedRow('skills', id, userId);
  await execute(`DELETE FROM ${TABLES.skills} WHERE id = ?`, [id]);
}

export async function addCertification(userId: number, input: CertificationInput): Promise<Row> {
  const id = await insertRow(
    TABLES.certifications,
    ['user_id', 'name', 'issuing_organization', 'issue_date', 'expiration_date', 'credential_id', 'credential_url'],
    [
      userId, input.name, input.issuingOrganization ?? null, input.issueDate ?? null,
      input.expirationDate ?? null, input.credentialId ?? null, input.credentialUrl ?? null,
    ],
  );
  return getOwnedRow('certifications', id, userId);
}

export async function updateCertification(userId: number, id: number, input: CertificationInput): Promise<Row> {
  await getOwnedRow('certifications', id, userId);
  await updateRow(
    TABLES.certifications,
    id,
    ['name', 'issuing_organization', 'issue_date', 'expiration_date', 'credential_id', 'credential_url'],
    [
      input.name, input.issuingOrganization ?? null, input.issueDate ?? null,
      input.expirationDate ?? null, input.credentialId ?? null, input.credentialUrl ?? null,
    ],
  );
  return getOwnedRow('certifications', id, userId);
}

export async function deleteCertification(userId: number, id: number): Promise<void> {
  await getOwnedRow('certifications', id, userId);
  await execute(`DELETE FROM ${TABLES.certifications} WHERE id = ?`, [id]);
}

export async function addReferee(userId: number, input: RefereeInput): Promise<Row> {
  const id = await insertRow(
    TABLES.referees,
    ['user_id', 'name', 'title', 'company', 'email', 'phone', 'relationship'],
    [userId, input.name, input.title ?? null, input.company ?? null, input.email ?? null, input.phone ?? null, input.relationship ?? null],
  );
  return getOwnedRow('referees', id, userId);
}

export async function updateReferee(userId: number, id: number, input: RefereeInput): Promise<Row> {
  await getOwnedRow('referees', id, userId);
  await updateRow(
    TABLES.referees,
    id,
    ['name', 'title', 'company', 'email', 'phone', 'relationship'],
    [input.name, input.title ?? null, input.company ?? null, input.email ?? null, input.phone ?? null, input.relationship ?? null],
  );
  return getOwnedRow('referees', id, userId);
}

export async function deleteReferee(userId: number, id: number): Promise<void> {
  await getOwnedRow('referees', id, userId);
  await execute(`DELETE FROM ${TABLES.referees} WHERE id = ?`, [id]);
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