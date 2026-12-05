# Active Jobs Zone — API Reference

Base URL (development): `http://localhost:5000/api`  
Base URL (production): `https://activejobz-backend.onrender.com/api`

Protected routes require `Authorization: Bearer <token>`. Tokens are returned by `POST /auth/register`, `POST /auth/login`, and `PATCH /auth/password` (`HS256`, 7-day default expiry).

## Conventions

- Request/response bodies are JSON unless stated otherwise.
- Paginated responses return resource envelopes `{ jobs, meta }` or `{ applications, meta }` where `meta` is `{ page, limit, total, totalPages }`.
- Errors use `{ "error": { "message": string, "details"?: unknown } }`.
- Roles: `job_seeker`, `employer`.

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | Liveness probe. Returns `{ status, time }`. |

## Authentication

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| POST | `/auth/register` | Public | `{ email, password, role, firstName, lastName, phone?, companyName? }` | `201 { user, token }` |
| POST | `/auth/login` | Public | `{ email, password }` | `{ user, token }` |
| POST | `/auth/logout` | Any | - | `{ message }` (revokes prior JWTs) |
| GET | `/auth/me` | Any | - | `{ user }` |
| PATCH | `/auth/password` | Any | `{ currentPassword, newPassword }` | `{ message, token }` |

## Jobs & Companies (Public)

| Method | Path | Query / params | Response |
| --- | --- | --- | --- |
| GET | `/jobs` | `search, location, city, employmentType, workMode, employerId, page, limit` | `{ jobs, meta }` |
| GET | `/jobs/:id` | - | `{ job }` |
| GET | `/companies` | - | `{ companies }` |
| GET | `/companies/:slug` | - | `{ company }` incl. `jobs[]` |

## Job Seeker Profile

All routes require role `job_seeker`. `PATCH` routes accept partial payloads (`at least one field required`).

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/profile` | - | `{ profile }` |
| GET | `/profile/completeness` | - | `{ percentage, missing[] }` |
| PUT | `/profile/personal` | personal info fields | `{ profile }` |
| POST / PATCH / DELETE | `/profile/education(/:id)` | education fields | `201 { item }` / `{ item }` / `204` |
| POST / PATCH / DELETE | `/profile/experience(/:id)` | experience fields | `201 { item }` / `{ item }` / `204` |
| POST / PATCH / DELETE | `/profile/skills(/:id)` | skill fields | `201 { item }` / `{ item }` / `204` |
| POST / PATCH / DELETE | `/profile/certifications(/:id)` | certification fields | `201 { item }` / `{ item }` / `204` |
| POST / PATCH / DELETE | `/profile/referees(/:id)` | referee fields | `201 { item }` / `{ item }` / `204` |

## Documents

Files are limited to PDF, DOC, DOCX, PNG, and JPG (extension + MIME + magic-byte validated, max 10 MB).

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/documents` | `job_seeker` | - | `{ documents }` |
| POST | `/documents` | `job_seeker` | multipart: `file`, `kind` | `201 { document }` |
| GET | `/documents/:id/download` | `job_seeker` (owner) or `employer` (attached to applicant on own job) | - | Binary file |
| POST | `/documents/:id/primary` | `job_seeker` | - | `{ document }` |
| DELETE | `/documents/:id` | `job_seeker` | - | `204` |

## Applications & Saved Jobs

All routes require role `job_seeker`.

| Method | Path | Body / query | Response |
| --- | --- | --- | --- |
| GET | `/applications` | `status, jobId, search, page, limit` | `{ applications, meta }` |
| GET | `/applications/:id` | - | `{ application }` incl. `history[]` |
| POST | `/jobs/:jobId/apply` | `{ coverLetter?, documentId? }` | `201 { application }` |
| POST | `/applications/:id/withdraw` | - | `204` |
| GET | `/saved-jobs` | - | `{ jobs }` |
| POST | `/saved-jobs/:jobId/toggle` | - | `{ saved: boolean }` |

## Employer

All routes require role `employer`.

| Method | Path | Body / query | Response |
| --- | --- | --- | --- |
| GET | `/employer/company` | - | `{ company }` |
| PUT | `/employer/company` | company profile fields | `{ company }` |
| GET | `/employer/dashboard` | - | `{ company, totals, recentApplications }` |
| GET | `/employer/jobs` | `status, search, page, limit` | `{ jobs, meta }` (includes `applicantCount`) |
| POST | `/employer/jobs` | job fields | `201 { job }` |
| GET | `/employer/jobs/:id` | - | `{ job }` |
| PATCH | `/employer/jobs/:id` | partial job fields (`status`: `draft`/`published`/`closed`/`archived`) | `{ job }` |
| DELETE | `/employer/jobs/:id` | - | `204` (`409` if applications exist) |
| GET | `/employer/jobs/:jobId/applicants` | `status, search, page, limit` | `{ applications, meta }` |
| GET | `/employer/applications/:id` | - | `{ application }` incl. seeker profile, attached document & `history[]` |
| PATCH | `/employer/applications/:id/status` | `{ status, note? }` | `{ application }` |

## AI Assistants

Require `job_seeker` and configured LLM (`LLM_*`). Return `503` when unconfigured.

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/ai/jobs/:jobId/analyze` | - | `{ jobId, match, analysis }` |
| POST | `/ai/jobs/:jobId/tailor-cv` | - | `201 { document, content }` |
| POST | `/ai/jobs/:jobId/cover-letter` | `{ notes?, companyName?, role? }` | `201 { document, body }` |

## Seeker Interests, Trackers, External Jobs & Sync

| Method | Path | Auth | Body / query | Response |
| --- | --- | --- | --- | --- |
| GET | `/interests` | `job_seeker` | - | `{ interests }` |
| PUT | `/interests` | `job_seeker` | `{ targetRoles, skills, preferredLocations, workModes, salaryMin?, salaryMax?, salaryCurrency, onboardingCompleted? }` | `{ interests }` |
| GET | `/trackers` | `job_seeker` | - | `{ trackers }` |
| POST | `/trackers/resolve` | `job_seeker` | `{ careersUrl }` | `{ resolution }` |
| POST | `/trackers` | `job_seeker` | `{ companyName, careersUrl }` | `201 { tracker }` (`422` upsell if non-free ATS) |
| DELETE | `/trackers/:id` | `job_seeker` | - | `204` |
| GET | `/external-jobs` | `job_seeker` | `search, workMode, provider, tier, onlyTracked, page, limit` | `{ jobs, meta, planSlug }` |
| POST | `/external-jobs/search` | `job_seeker` | `{ keyword, location?, remoteOnly?, sources? }` | `{ jobs, sourcesQueried, cacheHits, estimatedCostMicro, warnings }` |
| POST | `/external-jobs/refresh` | `job_seeker` | - | `{ trackersSynced, jobsUpserted, estimatedCostMicro, warnings }` |
| POST | `/external-jobs/rank` | `job_seeker` (`premium`) | - | `{ rankings: [{ id, score, reason }] }` |
| POST | `/sync/run` | Header `X-Cron-Secret` | - | `{ run }` |

## Billing (Paystack)

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/billing/plans` | Public | - | `{ plans }` |
| GET | `/billing/subscription` | `job_seeker` | - | `{ subscription }` |
| POST | `/billing/checkout` | `job_seeker` | `{ planSlug: 'pro' \| 'premium', callbackUrl? }` | `201 { authorizationUrl, accessCode, reference, planSlug }` |
| POST | `/billing/verify` | `job_seeker` | `{ reference }` | `{ subscription }` |
| POST | `/billing/cancel` | `job_seeker` | - | `{ subscription }` (downgrades to `free`) |
| POST | `/billing/paystack/webhook` | Paystack HMAC (`x-paystack-signature`) | Paystack event JSON | `{ handled, event }` |
