import { execute, query, transaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { computeMatch, type MatchProfile } from '../../utils/match.js';
import { buildPageMeta, parsePagination, type PageMeta } from '../../utils/pagination.js';
import { escapeLike } from '../../utils/sql.js';
import { normaliseJob } from '../jobs/jobs.service.js';
import type {
  ApplicationQuery,
  ApplyInput,
  StatusUpdateInput,
} from './applications.schemas.js';

type Row = Record<string, unknown>;

const APPLICATION_COLUMNS = `
  a.id, a.job_id, a.seeker_id, a.document_id, a.cover_letter, a.match_score, a.match_reasons,
  a.status, a.applied_at, a.updated_at,
  j.title AS job_title, j.location AS job_location, j.city AS job_city, j.employment_type,
  j.work_mode, j.salary_min, j.salary_max, j.salary_currency,
  e.company_name, e.company_slug, e.logo_url,
  u.first_name, u.last_name, u.email
`;

function parseMatchReasons(value: unknown): unknown {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value;
}

function normaliseApplication(row: Row): Row {
  return {
    ...row,
    jobTitle: row.job_title,
    jobLocation: row.job_location,
    jobCity: row.job_city,
    employmentType: row.employment_type,
    workMode: row.work_mode,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    salaryCurrency: row.salary_currency,
    companyName: row.company_name,
    companySlug: row.company_slug,
    logoUrl: row.logo_url,
    seekerName: `${row.first_name} ${row.last_name}`.trim(),
    matchScore: row.match_score,
    matchReasons: parseMatchReasons(row.match_reasons),
    coverLetter: row.cover_letter,
    appliedAt: row.applied_at,
    job: {
      id: row.job_id,
      title: row.job_title,
      location: row.job_location,
      city: row.job_city,
      employmentType: row.employment_type,
      workMode: row.work_mode,
      company: { name: row.company_name, slug: row.company_slug, logoUrl: row.logo_url },
    },
  };
}

async function buildMatchProfile(userId: number): Promise<MatchProfile> {
  const profileRows = await query<Row>('SELECT headline, summary, location, years_experience FROM job_seeker_profiles WHERE user_id = ?', [userId]);
  const skillRows = await query<Row>('SELECT name FROM skills WHERE user_id = ?', [userId]);
  const profile = profileRows[0] ?? {};
  return {
    skills: skillRows.map((row) => String(row.name)),
    yearsExperience: profile.years_experience === null || profile.years_experience === undefined ? null : Number(profile.years_experience),
    headline: (profile.headline as string | null) ?? null,
    summary: (profile.summary as string | null) ?? null,
    location: (profile.location as string | null) ?? null,
  };
}

export async function applyForJob(userId: number, jobId: number, input: ApplyInput): Promise<Row> {
  const jobRows = await query<Row>('SELECT * FROM job_listings WHERE id = ?', [jobId]);
  const job = jobRows[0];
  if (!job || job.status !== 'published') {
    throw ApiError.badRequest('This job is not open for applications');
  }
  if (job.expires_at && new Date(`${String(job.expires_at).replace(' ', 'T')}Z`).getTime() <= Date.now()) {
    throw ApiError.badRequest('This job listing has expired');
  }

  const duplicate = await query<Row>('SELECT id FROM applications WHERE job_id = ? AND seeker_id = ?', [jobId, userId]);
  if (duplicate[0]) {
    throw ApiError.conflict('You have already applied to this job');
  }

  let documentId: number | null = null;
  if (input.documentId) {
    const documents = await query<Row>('SELECT id FROM documents WHERE id = ? AND user_id = ?', [input.documentId, userId]);
    if (!documents[0]) throw ApiError.badRequest('The selected CV does not belong to you');
    documentId = input.documentId;
  } else {
    const primary = await query<Row>("SELECT id FROM documents WHERE user_id = ? AND kind = 'cv' ORDER BY is_primary_cv DESC LIMIT 1", [userId]);
    documentId = primary[0] ? Number(primary[0].id) : null;
  }

  const match = computeMatch(await buildMatchProfile(userId), {
    title: String(job.title),
    description: String(job.description),
    requirements: (job.requirements as string | null) ?? null,
    location: (job.location as string | null) ?? null,
  });

  let applicationId: number;
  try {
    applicationId = await transaction(async (connection) => {
      const [result] = await connection.execute(
        'INSERT INTO applications (job_id, seeker_id, document_id, cover_letter, match_score, match_reasons) VALUES (?, ?, ?, ?, ?, ?)',
        [jobId, userId, documentId, input.coverLetter ?? null, match.score, JSON.stringify(match.reasons)],
      );
      const insertedId = Number((result as { insertId: number }).insertId);
      await connection.execute(
        'INSERT INTO application_status_history (application_id, status, note, changed_by) VALUES (?, ?, ?, ?)',
        [insertedId, 'submitted', 'Application received', userId],
      );
      return insertedId;
    });
  } catch (err) {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw ApiError.conflict('You have already applied to this job');
    }
    throw err;
  }

  return getSeekerApplication(userId, applicationId);
}

export async function listSeekerApplications(userId: number, queryParams: ApplicationQuery): Promise<{ items: Row[]; meta: PageMeta }> {
  const page = parsePagination(queryParams);
  const conditions = ['a.seeker_id = ?'];
  const params: unknown[] = [userId];

  if (queryParams.status) {
    conditions.push('a.status = ?');
    params.push(queryParams.status);
  }
  if (queryParams.jobId) {
    conditions.push('a.job_id = ?');
    params.push(queryParams.jobId);
  }
  if (queryParams.search) {
    conditions.push("(j.title LIKE ? ESCAPE '\\\\' OR e.company_name LIKE ? ESCAPE '\\\\')");
    const like = `%${escapeLike(queryParams.search)}%`;
    params.push(like, like);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const countRows = await query<Row>(
    `SELECT COUNT(*) AS total
     FROM applications a
     JOIN job_listings j ON j.id = a.job_id
     JOIN employer_profiles e ON e.user_id = j.employer_id
     ${where}`,
    params,
  );
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await query<Row>(
    `SELECT ${APPLICATION_COLUMNS} FROM applications a
     JOIN job_listings j ON j.id = a.job_id
     JOIN employer_profiles e ON e.user_id = j.employer_id
     JOIN users u ON u.id = a.seeker_id
     ${where} ORDER BY a.applied_at DESC LIMIT ? OFFSET ?`,
    [...params, page.limit, page.offset],
  );

  return { items: rows.map(normaliseApplication), meta: buildPageMeta(page.page, page.limit, total) };
}

export async function getSeekerApplication(userId: number, applicationId: number): Promise<Row> {
  const rows = await query<Row>(
    `SELECT ${APPLICATION_COLUMNS} FROM applications a
     JOIN job_listings j ON j.id = a.job_id
     JOIN employer_profiles e ON e.user_id = j.employer_id
     JOIN users u ON u.id = a.seeker_id
     WHERE a.id = ? AND a.seeker_id = ?`,
    [applicationId, userId],
  );
  if (!rows[0]) throw ApiError.notFound('Application not found');

  const history = await query<Row>(
    'SELECT id, status, note, created_at FROM application_status_history WHERE application_id = ? ORDER BY created_at DESC, id DESC',
    [applicationId],
  );

  return { ...normaliseApplication(rows[0]), history };
}

export async function listJobApplicants(
  employerId: number,
  jobId: number,
  queryParams: ApplicationQuery,
): Promise<{ items: Row[]; meta: PageMeta }> {
  const ownership = await query<Row>('SELECT id FROM job_listings WHERE id = ? AND employer_id = ?', [jobId, employerId]);
  if (!ownership[0]) throw ApiError.notFound('Job not found');

  const page = parsePagination(queryParams);
  const conditions = ['a.job_id = ?'];
  const params: unknown[] = [jobId];

  if (queryParams.status) {
    conditions.push('a.status = ?');
    params.push(queryParams.status);
  }
  if (queryParams.search) {
    conditions.push("(u.first_name LIKE ? ESCAPE '\\\\' OR u.last_name LIKE ? ESCAPE '\\\\' OR u.email LIKE ? ESCAPE '\\\\')");
    const like = `%${escapeLike(queryParams.search)}%`;
    params.push(like, like, like);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const countRows = await query<Row>(`SELECT COUNT(*) AS total FROM applications a JOIN users u ON u.id = a.seeker_id ${where}`, params);
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await query<Row>(
    `SELECT ${APPLICATION_COLUMNS} FROM applications a
     JOIN job_listings j ON j.id = a.job_id
     JOIN employer_profiles e ON e.user_id = j.employer_id
     JOIN users u ON u.id = a.seeker_id
     ${where} ORDER BY a.applied_at DESC LIMIT ? OFFSET ?`,
    [...params, page.limit, page.offset],
  );

  return { items: rows.map(normaliseApplication), meta: buildPageMeta(page.page, page.limit, total) };
}

export async function getApplicantDetail(employerId: number, applicationId: number): Promise<Row> {
  const rows = await query<Row>(
    `SELECT ${APPLICATION_COLUMNS} FROM applications a
     JOIN job_listings j ON j.id = a.job_id
     JOIN employer_profiles e ON e.user_id = j.employer_id
     JOIN users u ON u.id = a.seeker_id
     WHERE a.id = ? AND j.employer_id = ?`,
    [applicationId, employerId],
  );
  if (!rows[0]) throw ApiError.notFound('Application not found');

  const seekerId = Number(rows[0].seeker_id);
  const attachedDocumentId = rows[0].document_id == null ? null : Number(rows[0].document_id);

  const [profileRows, education, experience, skills, certifications, documents, history] = await Promise.all([
    query<Row>('SELECT headline, summary, location, city, country, postal_code, linkedin_url, website_url, years_experience, current_title FROM job_seeker_profiles WHERE user_id = ?', [seekerId]),
    query<Row>('SELECT * FROM education WHERE user_id = ? ORDER BY sort_order, start_date DESC', [seekerId]),
    query<Row>('SELECT * FROM experience WHERE user_id = ? ORDER BY sort_order, start_date DESC', [seekerId]),
    query<Row>('SELECT * FROM skills WHERE user_id = ? ORDER BY name', [seekerId]),
    query<Row>('SELECT * FROM certifications WHERE user_id = ? ORDER BY issue_date DESC', [seekerId]),
    attachedDocumentId
      ? query<Row>('SELECT id, kind, file_name, file_size, mime_type, is_primary_cv, created_at FROM documents WHERE id = ? AND user_id = ?', [attachedDocumentId, seekerId])
      : Promise.resolve([] as Row[]),
    query<Row>('SELECT id, status, note, created_at FROM application_status_history WHERE application_id = ? ORDER BY created_at DESC, id DESC', [applicationId]),
  ]);

  return {
    ...normaliseApplication(rows[0]),
    seeker: {
      id: seekerId,
      name: `${rows[0].first_name} ${rows[0].last_name}`.trim(),
      email: rows[0].email,
      profile: profileRows[0] ?? null,
      education,
      experience,
      skills,
      certifications,
      documents,
    },
    history,
  };
}

export async function updateApplicationStatus(
  employerId: number,
  applicationId: number,
  input: StatusUpdateInput,
  changedBy: number,
): Promise<Row> {
  const rows = await query<Row>(
    `SELECT a.id FROM applications a JOIN job_listings j ON j.id = a.job_id WHERE a.id = ? AND j.employer_id = ?`,
    [applicationId, employerId],
  );
  if (!rows[0]) throw ApiError.notFound('Application not found');

  await transaction(async (connection) => {
    await connection.execute('UPDATE applications SET status = ? WHERE id = ?', [input.status, applicationId]);
    await connection.execute(
      'INSERT INTO application_status_history (application_id, status, note, changed_by) VALUES (?, ?, ?, ?)',
      [applicationId, input.status, input.note ?? null, changedBy],
    );
  });

  return getApplicantDetail(employerId, applicationId);
}

export async function withdrawApplication(userId: number, applicationId: number): Promise<void> {
  const rows = await query<Row>('SELECT id, status FROM applications WHERE id = ? AND seeker_id = ?', [applicationId, userId]);
  if (!rows[0]) throw ApiError.notFound('Application not found');
  if (rows[0].status === 'hired') {
    throw ApiError.badRequest('A hired application cannot be withdrawn');
  }
  await transaction(async (connection) => {
    await connection.execute('DELETE FROM application_status_history WHERE application_id = ?', [applicationId]);
    await connection.execute('DELETE FROM applications WHERE id = ?', [applicationId]);
  });
}

export async function toggleSavedJob(userId: number, jobId: number): Promise<{ saved: boolean }> {
  const job = await query<Row>('SELECT id FROM job_listings WHERE id = ? AND status = ?', [jobId, 'published']);
  if (!job[0]) throw ApiError.notFound('Job not found');

  const existing = await query<Row>('SELECT id FROM saved_jobs WHERE user_id = ? AND job_id = ?', [userId, jobId]);
  if (existing[0]) {
    await execute('DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?', [userId, jobId]);
    return { saved: false };
  }
  await execute('INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)', [userId, jobId]);
  return { saved: true };
}

export async function listSavedJobs(userId: number): Promise<Row[]> {
  const rows = await query<Row>(
    `SELECT j.id, j.employer_id, j.title, j.location, j.city, j.country, j.employment_type, j.work_mode,
            j.salary_min, j.salary_max, j.salary_currency, j.published_at,
            e.company_name, e.company_slug, e.logo_url, e.industry, e.company_size, s.created_at AS saved_at
     FROM saved_jobs s
     JOIN job_listings j ON j.id = s.job_id
     JOIN employer_profiles e ON e.user_id = j.employer_id
     WHERE s.user_id = ? AND j.status = 'published'
     ORDER BY s.created_at DESC`,
    [userId],
  );
  return rows.map(normaliseJob);
}

export async function getSavedJobIds(userId: number): Promise<number[]> {
  const rows = await query<Row>('SELECT job_id FROM saved_jobs WHERE user_id = ?', [userId]);
  return rows.map((row) => Number(row.job_id));
}
