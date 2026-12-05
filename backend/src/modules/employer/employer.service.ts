import { execute, query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { slugify } from '../../utils/sql.js';
import type { CompanyProfileInput } from './employer.schemas.js';
import {
  createJob as createJobInService,
  deleteJob as deleteJobInService,
  getEmployerJob,
  listEmployerJobs,
  updateJob as updateJobInService,
} from '../jobs/jobs.service.js';
import {
  getApplicantDetail as getApplicationDetail,
  listJobApplicants,
  updateApplicationStatus as updateApplicationStatusInService,
} from '../applications/applications.service.js';
import type { JobCreateInput, JobQuery, JobUpdateInput } from '../jobs/jobs.schemas.js';
import type { ApplicationQuery, StatusUpdateInput } from '../applications/applications.schemas.js';

type Row = Record<string, unknown>;

const COMPANY_COLUMNS = `
  e.user_id AS employer_id, e.company_name, e.company_slug, e.industry, e.company_size,
  e.website, e.logo_url, e.description, e.location, e.is_published, e.created_at, e.updated_at
`;

export async function getCompanyProfile(employerId: number): Promise<Row> {
  const rows = await query<Row>(`SELECT ${COMPANY_COLUMNS} FROM employer_profiles e WHERE e.user_id = ?`, [employerId]);
  if (!rows[0]) throw ApiError.notFound('Company profile not found');

  const counts = await query<Row>(
    `SELECT
       SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS open_jobs,
       COUNT(*) AS total_jobs
     FROM job_listings WHERE employer_id = ?`,
    [employerId],
  );

  return { ...rows[0], openJobs: Number(counts[0]?.open_jobs ?? 0), totalJobs: Number(counts[0]?.total_jobs ?? 0) };
}

async function generateCompanySlug(companyName: string, employerId: number): Promise<string> {
  const base = slugify(companyName) || `company-${employerId}`;
  let candidate = base;
  let suffix = 2;
  for (;;) {
    const existing = await query<Row>(
      'SELECT user_id FROM employer_profiles WHERE company_slug = ? AND user_id <> ? LIMIT 1',
      [candidate, employerId],
    );
    if (existing.length === 0) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

export async function updateCompanyProfile(employerId: number, input: CompanyProfileInput): Promise<Row> {
  const rows = await query<Row>('SELECT company_slug FROM employer_profiles WHERE user_id = ?', [employerId]);
  if (!rows[0]) throw ApiError.notFound('Company profile not found');

  let slug = String(rows[0].company_slug ?? '');
  if (!slug) {
    slug = await generateCompanySlug(input.companyName, employerId);
  }

  await execute(
    `UPDATE employer_profiles SET company_name = ?, company_slug = ?, industry = ?, company_size = ?,
       website = ?, description = ?, location = ?, is_published = ?, updated_at = NOW()
     WHERE user_id = ?`,
    [
      input.companyName,
      slug,
      input.industry ?? null,
      input.companySize ?? null,
      input.website || null,
      input.description ?? null,
      input.location ?? null,
      input.isPublished === false ? 0 : 1,
      employerId,
    ],
  );

  return getCompanyProfile(employerId);
}

async function assertProfileReady(employerId: number): Promise<void> {
  const rows = await query<Row>('SELECT company_name, is_published FROM employer_profiles WHERE user_id = ?', [employerId]);
  const profile = rows[0];
  if (!profile || !profile.company_name) {
    throw ApiError.badRequest('Complete your company profile before posting a job');
  }
}

export async function listJobs(employerId: number, queryParams: JobQuery) {
  return listEmployerJobs(employerId, queryParams);
}

export async function getJob(employerId: number, id: number): Promise<Row> {
  return getEmployerJob(employerId, id);
}

export async function createJob(employerId: number, input: JobCreateInput): Promise<Row> {
  await assertProfileReady(employerId);
  return createJobInService(employerId, input);
}

export async function updateJob(employerId: number, id: number, input: JobUpdateInput): Promise<Row> {
  await assertProfileReady(employerId);
  return updateJobInService(employerId, id, input);
}

export async function deleteJob(employerId: number, id: number): Promise<void> {
  return deleteJobInService(employerId, id);
}

export async function getDashboard(employerId: number): Promise<Row> {
  const company = await getCompanyProfile(employerId);

  const totals = await query<Row>(
    `SELECT
       COUNT(a.id) AS total_applicants,
       SUM(CASE WHEN a.status = 'shortlisted' THEN 1 ELSE 0 END) AS shortlisted,
       SUM(CASE WHEN a.status = 'under_review' THEN 1 ELSE 0 END) AS under_review,
       SUM(CASE WHEN a.status = 'hired' THEN 1 ELSE 0 END) AS hired
     FROM applications a JOIN job_listings j ON j.id = a.job_id WHERE j.employer_id = ?`,
    [employerId],
  );

  const recent = await query<Row>(
    `SELECT a.id, a.status, a.applied_at, a.match_score,
            u.first_name, u.last_name, j.title AS job_title, j.id AS job_id
     FROM applications a
     JOIN job_listings j ON j.id = a.job_id
     JOIN users u ON u.id = a.seeker_id
     WHERE j.employer_id = ?
     ORDER BY a.applied_at DESC LIMIT 5`,
    [employerId],
  );

  return {
    company,
    totals: {
      totalApplicants: Number(totals[0]?.total_applicants ?? 0),
      shortlisted: Number(totals[0]?.shortlisted ?? 0),
      underReview: Number(totals[0]?.under_review ?? 0),
      hired: Number(totals[0]?.hired ?? 0),
    },
    recentApplications: recent,
  };
}

export async function listApplicants(employerId: number, jobId: number, queryParams: ApplicationQuery) {
  return listJobApplicants(employerId, jobId, queryParams);
}

export async function getApplicant(employerId: number, applicationId: number): Promise<Row> {
  return getApplicationDetail(employerId, applicationId);
}

export async function updateStatus(
  employerId: number,
  applicationId: number,
  input: StatusUpdateInput,
  changedBy: number,
): Promise<Row> {
  return updateApplicationStatusInService(employerId, applicationId, input, changedBy);
}