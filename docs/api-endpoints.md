# ActiveJobz - API Reference

Base URL (development): `http://localhost:5000/api`
Base URL (production): `https://<render-service>.onrender.com/api`

All protected routes require an `Authorization: Bearer <token>` header. Tokens are returned by
`POST /auth/register` and `POST /auth/login` and expire after 7 days by default.

## Conventions

- Request and response bodies are JSON unless stated otherwise.
- Paginated responses return `{ items: [...], meta: { page, limit, total, totalPages } }` or a
  resource-specific envelope such as `{ jobs, meta }` / `{ applications, meta }`.
- Errors use `{ "error": { "message": string, "details"?: unknown } }`.
- Roles: `job_seeker`, `employer`. Every user has exactly one role.

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | Liveness probe. Returns `{ status, time }`. |

## Authentication

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| POST | `/auth/register` | Public | `{ email, password, role, firstName, lastName, phone?, companyName? }` | `201 { user, token }` |
| POST | `/auth/login` | Public | `{ email, password }` | `{ user, token }` |
| GET | `/auth/me` | Any | - | `{ user }` |
| PATCH | `/auth/password` | Any | `{ currentPassword, newPassword }` | `{ message }` |

`password` must be at least 8 characters. `companyName` is stored on the employer profile and can
be completed later on the company profile screen.

## Jobs (public)

| Method | Path | Query / params | Response |
| --- | --- | --- | --- |
| GET | `/jobs` | `search, location, city, employmentType, workMode, page, limit` | `{ jobs, meta }` |
| GET | `/jobs/:id` | - | `{ job }` |
| GET | `/companies` | - | `{ companies }` (published companies with `open_jobs`) |
| GET | `/companies/:slug` | - | `{ company }` incl. `jobs[]` |

## Job seeker profile

All routes require role `job_seeker`.

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/profile` | - | `{ profile }` |
| GET | `/profile/completeness` | - | `{ percentage, missing[] }` |
| PUT | `/profile/personal` | personal info fields | `{ profile }` |
| POST | `/profile/education` | education entry | `201 { item }` |
| PATCH | `/profile/education/:id` | education entry | `{ item }` |
| DELETE | `/profile/education/:id` | - | `204` |
| POST | `/profile/experience` | experience entry | `201 { item }` |
| PATCH | `/profile/experience/:id` | experience entry | `{ item }` |
| DELETE | `/profile/experience/:id` | - | `204` |
| POST | `/profile/skills` | skill entry | `201 { item }` |
| PATCH | `/profile/skills/:id` | skill entry | `{ item }` |
| DELETE | `/profile/skills/:id` | - | `204` |
| POST | `/profile/certifications` | certification entry | `201 { item }` |
| PATCH | `/profile/certifications/:id` | certification entry | `{ item }` |
| DELETE | `/profile/certifications/:id` | - | `204` |
| POST | `/profile/referees` | referee entry | `201 { item }` |
| PATCH | `/profile/referees/:id` | referee entry | `{ item }` |
| DELETE | `/profile/referees/:id` | - | `204` |

## Documents

All routes require role `job_seeker`. Files are limited to PDF, DOC, DOCX, PNG and JPG, max 10 MB.

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/documents` | - | `{ documents }` |
| POST | `/documents` | multipart: `file`, `kind` (`cv`/`cover_letter`/`portfolio`/`other`) | `201 { document }` |
| GET | `/documents/:id/download` | - | Binary file (auth required) |
| POST | `/documents/:id/primary` | - | `{ document }` (CV only) |
| DELETE | `/documents/:id` | - | `204` |

## Applications and saved jobs

All routes require role `job_seeker`.

| Method | Path | Body / query | Response |
| --- | --- | --- | --- |
| GET | `/applications` | `status, page, limit` | `{ applications, meta }` |
| GET | `/applications/:id` | - | `{ application }` incl. `history[]` |
| POST | `/jobs/:jobId/apply` | `{ coverLetter?, documentId? }` | `201 { application }` |
| POST | `/applications/:id/withdraw` | - | `204` (not allowed once `hired`) |
| GET | `/saved-jobs` | - | `{ jobs }` |
| POST | `/saved-jobs/:jobId/toggle` | - | `{ saved: boolean }` |

`POST /jobs/:jobId/apply` computes a match score from the seeker's profile and returns `409` if the
seeker already applied.

## Employer

All routes require role `employer`.

| Method | Path | Body / query | Response |
| --- | --- | --- | --- |
| GET | `/employer/company` | - | `{ company }` |
| PUT | `/employer/company` | company profile fields | `{ company }` |
| GET | `/employer/dashboard` | - | `{ company, totals, recentApplications }` |
| GET | `/employer/jobs` | `status, page, limit` | `{ jobs, meta }` |
| POST | `/employer/jobs` | job fields (`status` optional) | `201 { job }` |
| GET | `/employer/jobs/:id` | - | `{ job }` |
| PATCH | `/employer/jobs/:id` | job fields (partial) | `{ job }` |
| DELETE | `/employer/jobs/:id` | - | `204` (`409` when applications exist) |
| GET | `/employer/jobs/:jobId/applicants` | `status, search, page, limit` | `{ applications, meta }` |
| GET | `/employer/applications/:id` | - | `{ application }` incl. seeker profile + `history[]` |
| PATCH | `/employer/applications/:id/status` | `{ status, note? }` | `{ application }` |

Posting or editing a job requires a completed company profile (`company_name` set).

## AI assistants

All routes require role `job_seeker` and a configured LLM (`LLM_PROVIDER`, `LLM_BASE_URL`,
`LLM_API_KEY`, `LLM_MODEL`). Without configuration they return `503`.

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/ai/jobs/:jobId/analyze` | - | `{ jobId, match, analysis }` |
| POST | `/ai/jobs/:jobId/tailor-cv` | - | `201 { document, content }` |
| POST | `/ai/jobs/:jobId/cover-letter` | `{ notes?, companyName?, role? }` | `201 { document, body }` |

Generated CVs and cover letters are stored in the seeker's document vault.

## Demo accounts

Seeded by `npm run seed` (password `Demo@1234`):

- Employers: `employer1@example.com`, `employer2@example.com`
- Job seekers: `seeker1@example.com` ... `seeker4@example.com`