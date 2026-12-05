import { execute, query } from '../../config/db.js';
import type { InterestsInput } from './interests.schemas.js';

type Row = Record<string, unknown>;

export interface SeekerInterests {
  targetRoles: string[];
  skills: string[];
  preferredLocations: string[];
  workModes: Array<'remote' | 'hybrid' | 'onsite'>;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  onboardingCompleted: boolean;
  updatedAt: string | null;
}

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((item) => String(item));
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function getInterests(userId: number): Promise<SeekerInterests> {
  const rows = await query<Row>('SELECT * FROM seeker_interests WHERE user_id = ? LIMIT 1', [userId]);
  const row = rows[0];
  if (!row) {
    return {
      targetRoles: [],
      skills: [],
      preferredLocations: [],
      workModes: [],
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'NGN',
      onboardingCompleted: false,
      updatedAt: null,
    };
  }
  return {
    targetRoles: parseStringArray(row.target_roles),
    skills: parseStringArray(row.skills),
    preferredLocations: parseStringArray(row.preferred_locations),
    workModes: parseStringArray(row.work_modes) as Array<'remote' | 'hybrid' | 'onsite'>,
    salaryMin: row.salary_min == null ? null : Number(row.salary_min),
    salaryMax: row.salary_max == null ? null : Number(row.salary_max),
    salaryCurrency: String(row.salary_currency ?? 'NGN'),
    onboardingCompleted: Number(row.onboarding_completed) === 1,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

export async function upsertInterests(userId: number, input: InterestsInput): Promise<SeekerInterests> {
  const completed =
    input.onboardingCompleted !== undefined
      ? input.onboardingCompleted
      : input.targetRoles.length > 0 || input.skills.length > 0;

  await execute(
    `INSERT INTO seeker_interests
       (user_id, target_roles, skills, preferred_locations, work_modes, salary_min, salary_max, salary_currency, onboarding_completed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       target_roles = VALUES(target_roles),
       skills = VALUES(skills),
       preferred_locations = VALUES(preferred_locations),
       work_modes = VALUES(work_modes),
       salary_min = VALUES(salary_min),
       salary_max = VALUES(salary_max),
       salary_currency = VALUES(salary_currency),
       onboarding_completed = VALUES(onboarding_completed),
       updated_at = NOW()`,
    [
      userId,
      JSON.stringify(input.targetRoles),
      JSON.stringify(input.skills),
      JSON.stringify(input.preferredLocations),
      JSON.stringify(input.workModes),
      input.salaryMin ?? null,
      input.salaryMax ?? null,
      input.salaryCurrency,
      completed ? 1 : 0,
    ],
  );

  return getInterests(userId);
}
