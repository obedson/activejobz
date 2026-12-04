import { execute, query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { buildPageMeta, parsePagination, type PageMeta } from '../../utils/pagination.js';
import type { JobCreateInput, JobQuery, JobUpdateInput } from './jobs.schemas.js';

type Row = Record<string, unknown>;

const JOB_COLUMNS = `
  j.id, j.employer_id, j.title, j.slug, j.description, j.requirements, j.responsibilities,
  j.employment_type, j.work_mode, j.location, j.city, j.country,
  j.salary_min, j.salary_max, j.salary_currency, j.status, j.published_at, j.expires_at,
  j.created_at, j.updated_at,
  e.company_name, e.company_slug, e.logo_url, e.industry, e.company_size
`;

interface FilterOptions {
  status?: string;
  employerId?: number;
  search?: string;
  location?: string;
  city?: string;
  employmentType?: string;
  workMode?: string;
  publishedOnly?: boolean;
}

function buildWhere(options: FilterOptions): { clause: string; params: unknown[] } {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (options.publishedOnly) {
    conditions.push("j.status = 'published'");
    conditions.push('(j.expires_at IS NULL OR j.expires_at > NOW())');
  } else if (options.status) {
    conditions.push('j.status = ?');
    params.push(options.status);
  }

  if (options.employerId) {
    conditions.push('j.employer_id = ?');
    params.push(options.employerId);
  }

  if (options.search) {
    conditions.push('(j.title LIKE ? OR j.description LIKE ? OR e.company_name LIKE ?)');
    const like = `%${options.search}%`;
    params.push(like, like, like);
  }

  if (options.location) {
    conditions.push('j.location LIKE ?');
    params.push(`%${options.location}%`);
  }

  if (options.city) {
    conditions.push('j.city LIKE ?');
    params.push(`%${options.city}%`);
  }

  if (options.employmentType) {
    conditions.push('j.employment_type = ?');
    params.push(options.employmentType);
  }

  if (options.workMode) {
    conditions.push('j.work_mode = ?');
    params.push(options.workMode);
  }

  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

function normaliseJob(row: Row): Row {
  return {
    ...row,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    salaryCurrency: row.salary_currency,
    employmentType: row.employment_type,
    workMode: row.work_mode,
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
    companyName: row.company_name,
    companySlug: row.company_slug,
    logoUrl: row.logo_url,
    company: row.company_name
      ? { name: row.company_name, slug: row.company_slug, logoUrl: row.logo_url, industry: row.industry, size: row.company_size }
      : null,
  };
}

export async function listPublicJobs(queryParams: JobQuery): Promise<{ items: Row[]; meta: PageMeta }> {
  const page = parsePagination(queryParams);
  const where = buildWhere({
    publishedOnly: true,
    search: queryParams.search,
    location: queryParams.location,
    city: queryParams.city,
    employmentType: queryParams.employmentType,
    workMode: queryParams.workMode,
    employerId: queryParams.employerId,
  });

  const countRows = await query<Row>(
    `SELECT COUNT(*) AS total FROM job_listings j JOIN employer_profiles e ON e.user_id = j.employer_id ${where.clause}`,
    where.params,
  );
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await query<Row>(
    `SELECT ${JOB_COLUMNS} FROM job_listings j JOIN employer_profiles e ON e.user_id = j.employer_id
     ${where.clause} ORDER BY j.published_at DESC, j.created_at DESC LIMIT ? OFFSET ?`,
    [...where.params, page.limit, page.offset],
  );

  return { items: rows.map(normaliseJob), meta: buildPageMeta(page.page, page.limit, total) };
}

export async function getPublicJob(id: number): Promise<Row> {
  const rows = await query<Row>(
    `SELECT ${JOB_COLUMNS} FROM job_listings j JOIN employer_profiles e ON e.user_id = j.employer_id WHERE j.id = ?`,
    [id],
  );
  const row = rows[0];
  if (!row) throw ApiError.notFound('Job not found');
  if (row.status !== 'published') throw ApiError.notFound('Job is not available');
  const applicationCount = await query<Row>('SELECT COUNT(*) AS total FROM applications WHERE job_id = ?', [id]);
  const saved = await query<Row>('SELECT COUNT(*) AS total FROM saved_jobs WHERE job_id = ?', [id]);
  return {
    ...normaliseJob(row),
    applicationCount: Number(applicationCount[0]?.total ?? 0),
    savedCount: Number(saved[0]?.total ?? 0),
  };
}

export async function listEmployerJobs(employerId: number, queryParams: JobQuery): Promise<{ items: Row[]; meta: PageMeta }> {
  const page = parsePagination(queryParams);
  const where = buildWhere({
    employerId,
    status: queryParams.status,
    search: queryParams.search,
  });

  const countRows = await query<Row>(
    `SELECT COUNT(*) AS total FROM job_listings j JOIN employer_profiles e ON e.user_id = j.employer_id ${where.clause}`,
    where.params,
  );
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await query<Row>(
    `SELECT ${JOB_COLUMNS} FROM job_listings j JOIN employer_profiles e ON e.user_id = j.employer_id
     ${where.clause} ORDER BY j.created_at DESC LIMIT ? OFFSET ?`,
    [...where.params, page.limit, page.offset],
  );

  const items = rows.map((row) => ({
    ...normaliseJob(row),
    applicantCount: 0,
  }));

  return { items, meta: buildPageMeta(page.page, page.limit, total) };
}

export async function getEmployerJob(employerId: number, id: number): Promise<Row> {
  const rows = await query<Row>(
    `SELECT ${JOB_COLUMNS} FROM job_listings j JOIN employer_profiles e ON e.user_id = j.employer_id WHERE j.id = ? AND j.employer_id = ?`,
    [id, employerId],
  );
  if (!rows[0]) throw ApiError.notFound('Job not found');
  const counts = await query<Row>('SELECT status, COUNT(*) AS total FROM applications WHERE job_id = ? GROUP BY status', [id]);
  const byStatus: Record<string, number> = {};
  for (const row of counts) byStatus[String(row.status)] = Number(row.total);
  return { ...normaliseJob(rows[0]), applicantsByStatus: byStatus, applicantCount: Object.values(byStatus).reduce((sum, value) => sum + value, 0) };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 200);
}

export async function createJob(employerId: number, input: JobCreateInput): Promise<Row> {
  const status = input.status ?? 'draft';
  const slugBase = slugify(input.title);
  const existing = await query<Row>('SELECT slug FROM job_listings WHERE slug LIKE ?', [`${slugBase}%`]);
  const slug = existing.length > 0 ? `${slugBase}-${existing.length + 1}` : slugBase;

  const result = await execute(
    `INSERT INTO job_listings
      (employer_id, title, slug, description, requirements, responsibilities, employment_type, work_mode,
       location, city, country, salary_min, salary_max, salary_currency, status, published_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      employerId, input.title, slug, input.description, input.requirements ?? null, input.responsibilities ?? null,
      input.employmentType ?? null, input.workMode ?? null, input.location ?? null, input.city ?? null,
      input.country ?? null, input.salaryMin ?? null, input.salaryMax ?? null, input.salaryCurrency ?? 'NGN',
      status, status === 'published' ? new Date() : null, input.expiresAt ?? null,
    ],
  );

  return getEmployerJob(employerId, Number(result.insertId));
}

export async function updateJob(employerId: number, id: number, input: JobUpdateInput): Promise<Row> {
  await getEmployerJob(employerId, id);

  const status = input.status;
  const publishedAt = status === 'published' ? new Date() : null;

  await execute(
    `UPDATE job_listings SET
       title = COALESCE(?, title), description = COALESCE(?, description),
       requirements = ?, responsibilities = ?, employment_type = ?, work_mode = ?,
       location = ?, city = ?, country = ?, salary_min = ?, salary_max = ?,
       salary_currency = COALESCE(?, salary_currency), status = COALESCE(?, status),
       published_at = COALESCE(?, published_at), expires_at = ?
     WHERE id = ? AND employer_id = ?`,
    [
      input.title ?? null, input.description ?? null,
      input.requirements ?? null, input.responsibilities ?? null,
      input.employmentType ?? null, input.workMode ?? null,
      input.location ?? null, input.city ?? null, input.country ?? null,
      input.salaryMin ?? null, input.salaryMax ?? null,
      input.salaryCurrency ?? null, status ?? null, publishedAt,
      input.expiresAt ?? null,
      id, employerId,
    ],
  );

  return getEmployerJob(employerId, id);
}

export async function deleteJob(employerId: number, id: number): Promise<void> {
  await getEmployerJob(employerId, id);
  const applications = await query<Row>('SELECT COUNT(*) AS total FROM applications WHERE job_id = ?', [id]);
  if (Number(applications[0]?.total ?? 0) > 0) {
    throw ApiError.conflict('This job has applications. Close or archive it instead of deleting.');
  }
  await execute('DELETE FROM saved_jobs WHERE job_id = ?', [id]);
  await execute('DELETE FROM job_listings WHERE id = ? AND employer_id = ?', [id, employerId]);
}

export async function listCompanies(): Promise<Row[]> {
  const rows = await query<Row>(
    `SELECT e.user_id AS employer_id, e.company_name, e.company_slug, e.industry, e.company_size,
            e.logo_url, e.description, e.location, e.is_published,
            COUNT(j.id) AS open_jobs
     FROM employer_profiles e
     LEFT JOIN job_listings j ON j.employer_id = e.user_id AND j.status = 'published'
     WHERE e.is_published = 1
     GROUP BY e.user_id
     ORDER BY e.company_name`,
  );
  return rows;
}

export async function getCompanyBySlug(slug: string): Promise<Row> {
  const rows = await query<Row>(
    `SELECT e.user_id AS employer_id, e.company_name, e.company_slug, e.industry, e.company_size,
            e.logo_url, e.description, e.location, e.website, e.is_published
     FROM employer_profiles e WHERE e.company_slug = ?`,
    [slug],
  );
  if (!rows[0]) throw ApiError.notFound('Company not found');

  const jobs = await query<Row>(
    `SELECT id, title, location, city, country, employment_type, work_mode, salary_min, salary_max, salary_currency, published_at
     FROM job_listings WHERE employer_id = ? AND status = 'published'
     ORDER BY published_at DESC LIMIT 20`,
    [rows[0].employer_id],
  );

  return { ...rows[0], jobs };
}