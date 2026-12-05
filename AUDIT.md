# Active Jobs Zone — Alignment, Security & Quality Audit (`AUDIT.md`)

**Audited:** 2026-12-05  
**Repository:** `https://github.com/obedson/activejobz` (local clone `C:\Users\NITDA\Desktop\PROJECTS\Activcv`)  
**Current Branch:** `tech4youth-project4` (`8113ff2`, matching `origin/main`; note local `main` is behind at `ee63c3a`)  
**Authoritative References:**
- TECH4YOUTH Full-Stack Web Development Capstone Project Handbook (Project 4: Job Recruitment and Application Platform)
- `activejobz-handover-prompt.md` (Sections 3, 5, 6, 7, 8)

---

## 1. Executive Alignment Verdict

**Verdict: PARTIALLY ALIGNED — Solid foundation, blocked from production/capstone sign-off by critical functional bugs, security hardening gaps, missing rebrand/UI polish, and unimplemented tiered AI job search.**

- **Baseline builds & tests:**
  - `backend`: `npm run typecheck` (0 errors), `npm run build` (clean), `npm test` (5 files, 39/39 unit tests pass — **0 integration tests** covering Express routes, RBAC, DB queries, or uploads).
  - `frontend`: `npm run typecheck` (0 errors), `npm run build` (clean Vite build).
  - Live health check: `GET https://activejobz-backend.onrender.com/api/health` returned `200 OK` (`{"status":"ok","time":"2026-12-05T07:05:34.261Z"}`).
- **Core stack:** Matches TECH4YOUTH Handbook Section 3 (HTML5, CSS3/Tailwind, TypeScript/JavaScript, React 18, React Router 6, Node.js, Express 4, MySQL 8 via `mysql2` parameterized SQL, JWT + bcrypt, Git/GitHub, Postman, Render).
- **Top blockers discovered:**
  1. **Broken Employer Applicants page (`frontend`):** `App.tsx:47` uses `:id`, while `EmployerApplicants.tsx:30` reads `useParams<{ jobId: string }>()`, making `jobId` always `undefined` (400 errors).
  2. **Broken Employer Document Download (`backend` + `frontend`):** `documents.routes.ts:9` restricts `/api/documents/:id/download` to `job_seeker`, so employers get `403 Forbidden` when downloading an applicant's CV (`EmployerApplicantDetail.tsx:85`). Both `SeekerDocuments.tsx:79` and `EmployerApplicantDetail.tsx:85` also hardcode `/api/documents/...` instead of `VITE_API_BASE_URL`.
  3. **Broken Partial `PATCH` Updates (`backend`):** `PATCH /api/employer/jobs/:id` (`jobs.service.ts:215-233`, `jobs.schemas.ts:17-22`) overwrites omitted nullable fields with `NULL`, resets `salaryCurrency` to `'NGN'`, and rejects `'closed'` / `'archived'` statuses. `PATCH /api/profile/*/:id` (`profile.routes.ts:28`, `profile.service.ts:176-312`) lacks `validate()` middleware and crashes or wipes columns on partial updates.
  4. **`expiresAt` MySQL Strict Mode Failure:** ISO-8601 timestamps from `EmployerJobEditor.tsx:139` fail MySQL `DATETIME` insertion (`jobs.service.ts:202,230`), and `EmployerJobEditor.tsx:96` formats `expires_at` incorrectly for `<input type="datetime-local">`.
  5. **Security Gaps:** Hardcoded `JWT_SECRET` fallback in `env.ts:37`; upload filter (`upload.ts:20-38`) trusts client MIME type and allows arbitrary extensions; `storage.ts:6-12` prefix check lacks `path.sep`; `is_active` unchecked on JWT requests; unvalidated URL schemes (`javascript:` XSS risk); production 500s not logged (`error.ts:48`); no rate limiting or `helmet`.
  6. **Tiered AI Job Search (Handover §6.2) Missing:** No interest onboarding/storage, Paystack subscription tiers, `treg` catalog adapters, cost guardrails, merged external job feed, or scheduled refresh.

---

## 2. G1 Alignment Gap Table (TECH4YOUTH Handbook Section 3 & Handover Goals)

| Requirement | Status | Evidence (`file:line`) | Fix |
|---|---|---|---|
| **Authentication (JWT + bcrypt)** | Partial | `backend/src/modules/auth/auth.service.ts:43-93`, `backend/src/middleware/auth.ts:23-53`, `backend/src/config/env.ts:37`, `frontend/src/lib/auth.tsx:25-100` | Fail fast if `JWT_SECRET` missing in production; pin `algorithms: ['HS256']`; check `users.is_active = 1`; wrap `register()` in a DB transaction; redirect authenticated users away from `/login` and `/register`; add Change Password UI for `PATCH /api/auth/password`. |
| **Role Authorization (RBAC)** | Partial (Bug) | `backend/src/app.ts:26-32`, `backend/src/modules/documents/documents.routes.ts:9,13`, `backend/src/modules/applications/applications.service.ts:239,254`, `frontend/src/components/ProtectedRoute.tsx:12-22` | Allow employers to download documents attached to applications for their own jobs (`GET /api/documents/:id/download`); restrict `getApplicantDetail` document list to attached/relevant document(s) rather than all seeker documents; preserve `location.search` in `ProtectedRoute`. |
| **MySQL Persistence (`mysql2`, parameterized SQL)** | Met (Caveats) | `db/migrations/001_init.sql:1-231`, `backend/src/config/db.ts:27-42`, `backend/src/db/migrate.ts:20-29` | All values use `?` placeholders. Escape `LIKE` wildcards (`%`, `_`) in `jobs.service.ts:44-58` and `applications.service.ts:199-203`. Track applied migrations or keep new `002_*.sql` migrations strictly idempotent because `migrate.ts` re-runs all `*.sql` files. |
| **CRUD Operations** | Partial (Broken) | `backend/src/modules/jobs/jobs.service.ts:159-236`, `backend/src/modules/jobs/jobs.schemas.ts:17-22`, `backend/src/modules/profile/profile.routes.ts:28`, `backend/src/modules/profile/profile.service.ts:176-312`, `frontend/src/pages/employer/JobEditor.tsx:95-96,139,282-290` | Fix partial `PATCH` semantics on jobs and profile items; allow `'closed'` and `'archived'` statuses in schema and UI; normalize `expiresAt` to MySQL `DATETIME` (`YYYY-MM-DD HH:mm:ss`) and `datetime-local` (`YYYY-MM-DDTHH:mm`); compute real `applicantCount` in `listEmployerJobs`. |
| **REST API** | Partial | `backend/src/app.ts:13-38`, `docs/api-endpoints.md`, `tests/activejobz.postman_collection.json` | Align `docs/api-endpoints.md` and Postman collection with actual response shapes (`{ jobs, meta }`, `{ applications, meta }`), query params, and new AI/subscription endpoints. |
| **Validation (Frontend & Backend)** | Partial | `backend/src/middleware/validate.ts:7-17`, `backend/src/modules/profile/profile.routes.ts:28`, `backend/src/modules/jobs/jobs.schemas.ts:15-16`, `frontend/src/lib/api.ts:69-70`, `frontend/src/pages/seeker/Profile.tsx:138-145,302-313,531,569`, `frontend/src/pages/employer/JobEditor.tsx:114-121`, `frontend/src/pages/seeker/Documents.tsx:51-56` | Add `validate()` on `PATCH /api/profile/*/:id`; validate `salaryMax >= salaryMin`, `http:`/`https:` URLs, and upload fields before disk write; render `ApiError.details` field errors in frontend forms; fix `required`, `type="email"`/`type="url"`, and client file type/size checks. |
| **Search & Filtering** | Partial | `backend/src/modules/jobs/jobs.service.ts:27-74`, `backend/src/modules/applications/applications.service.ts:131-145`, `frontend/src/pages/jobs/Jobs.tsx:35-40`, `frontend/src/pages/employer/Applicants.tsx:59-80`, `frontend/src/pages/employer/Jobs.tsx:93-105` | Wire `search` filter in `listSeekerApplications`; sync `Jobs.tsx` filters with `searchParams`; debounce `EmployerApplicants` search and wire search form; add keyword search to `EmployerJobs.tsx`; add pagination to `SeekerApplications`, `EmployerJobs`, `EmployerApplicants`, `SavedJobs`. |
| **Responsive UI (Mobile / Tablet / Desktop)** | Partial | `frontend/src/components/Navbar.tsx:50-115`, `frontend/src/components/Pagination.tsx:23-58`, `frontend/src/pages/employer/Applicants.tsx:124-157` | Replace mobile-overflowing table in `EmployerApplicants` with responsive cards/table; fix mobile `NavLink` `end` prop in `Navbar.tsx:105-114`; prevent nav crowding at `md` breakpoint; add `flex-wrap` to `Pagination`. |
| **Protected Routes (UI + API)** | Met (Minor gaps) | `frontend/src/App.tsx:35-48`, `frontend/src/components/ProtectedRoute.tsx:12-22`, `backend/src/app.ts:26-32` | Preserve `location.search` on login redirect; handle global 401 session expiry in `api.ts`; return NotFound or validation feedback cleanly on non-numeric `:id` params. |
| **Error Handling** | Partial | `backend/src/middleware/error.ts:19-54`, `backend/src/utils/llm.ts:63-96`, `backend/src/modules/ai/ai.service.ts:128-143` | Map MySQL `ER_DUP_ENTRY` (409), `ER_TRUNCATED_WRONG_VALUE` (400), and Multer errors (400); log 500s in production without leaking stacks; add LLM fetch timeout and 502 error mapping; Zod-validate `tailorCv` LLM JSON. |
| **Loading, Empty & Error States** | Partial | `frontend/src/pages/Home.tsx:98-143`, `frontend/src/pages/seeker/Applications.tsx:102-110`, `frontend/src/pages/employer/Jobs.tsx:108-118`, `frontend/src/pages/employer/Applicants.tsx:59-76,114-122`, `frontend/src/pages/seeker/Documents.tsx:169-178`, `frontend/src/pages/employer/JobEditor.tsx:98-104`, `frontend/src/pages/jobs/JobDetail.tsx:116-118` | Prevent `<EmptyState>` from rendering simultaneously under error `<Alert>` or while loading; toggle `loading` during `EmployerApplicants` fetches; show `<ErrorState>` instead of blank edit form on non-404 `EmployerJobEditor` failure; replace `window.location.reload()` retry handlers with `load()`. |
| **Dashboard / Workspace** | Partial | `frontend/src/pages/seeker/Dashboard.tsx:56,89,184-187`, `frontend/src/pages/employer/Dashboard.tsx:66-90` | Use `meta.total` for seeker application count (currently capped at 5); fix `"Headline and summary"` completion indicator; add subscription/AI match entry points. |
| **Deployment (Frontend + Backend)** | Met (Live caveats) | `https://activejobz.onrender.com`, `https://activejobz-backend.onrender.com/api/health`, `frontend/src/pages/seeker/Documents.tsx:79`, `frontend/src/pages/employer/ApplicantDetail.tsx:85` | Fix hardcoded `/api/documents/...` fetches to use `VITE_API_BASE_URL` so cross-origin Render static-site downloads work. Note Render local disk is ephemeral unless S3 is configured. |
| **`localStorage` Rule** | Met | `frontend/src/lib/api.ts:2`, `frontend/src/lib/auth.tsx:25` | Holds JWT token and UI user cache only. New seeker interests, trackers, subscriptions, and external jobs must persist in MySQL. |
| **Documentation & README** | Partial | `README.md`, `docs/proposal.md`, `docs/database-schema.md`, `docs/api-endpoints.md`, `docs/wireframes.md`, `tests/activejobz.postman_collection.json` | Rebrand to "Active Jobs Zone"; reconcile schema/API docs with implementation; fix broken Postman `PATCH` bodies and auto-set collection variables; document new AI/subscription endpoints. |
| **G2 Rebrand ("Active Jobs Zone")** | Pending | `frontend/index.html:6-7`, `Navbar.tsx:46-47`, `Footer.tsx:5`, `Home.tsx:66`, `Login.tsx:37,72`, `Register.tsx:82`, `README.md`, `docs/*`, `tests/*`, `package.json` | Update all display copy, titles, metadata, README, docs, and Postman collection to "Active Jobs Zone". Keep `"AJZ"` monogram only for compact icon/badge spaces. |
| **G3 UI Rebuild & Accessibility** | Pending | `frontend/src/index.css:20-31`, `frontend/src/components/*`, `frontend/src/pages/**` | Establish consistent design tokens, `:focus-visible` rings, WCAG AA contrast (fix `text-slate-400`/`500` contrast), explicit `aria-label`s, accessible tab/radiogroup ARIA, and replace `window.confirm()` with an accessible modal dialog. |
| **G6 AI: Existing (LongCat)** | Partial | `backend/src/modules/ai/ai.routes.ts:9`, `ai.service.ts:30-190`, `backend/src/utils/llm.ts:63-96`, `frontend/src/pages/jobs/JobDetail.tsx:165-195,296-363` | Keep LongCat provider abstraction working; fix `analyzeJob` to call `assertConfigured()` upfront; add timeout + Zod validation; surface structured `match` breakdown (`score`, `skillMatches`, `keywords`) and tailored CV download/selection in `JobDetail.tsx`. |
| **G6 AI: Tiered Search + Paystack + `treg`** | Missing | Not yet implemented | Add MySQL schema (`002_*.sql`), onboarding/profile interest capture, Paystack plan/subscription/webhook lifecycle, `treg` catalog HTTP client (`X-Treg-Token`), ATS board URL resolver, cost guardrails/caching/kill-switch, merged external job feed, and protected refresh/cron endpoint. |

---

## 3. Detailed Bugs Inventory (Prioritized)

### Critical
1. **`BUG-01` — `EmployerApplicants` always fails with `jobId = undefined`**  
   - **Location:** `frontend/src/App.tsx:47` (`path="employer/jobs/:id/applicants"`) vs `frontend/src/pages/employer/Applicants.tsx:30` (`const { jobId } = useParams<{ jobId: string }>();`).  
   - **Impact:** Clicking "Applicants" on any employer job sends requests to `/api/employer/jobs/undefined` and `/api/employer/jobs/undefined/applicants` (400 error).
2. **`BUG-02` — Employer cannot download applicant documents (403 + wrong origin)**  
   - **Location:** `backend/src/modules/documents/documents.routes.ts:9,13`, `documents.controller.ts:37`, `documents.service.ts:24-28`; `frontend/src/pages/employer/ApplicantDetail.tsx:85`; `frontend/src/pages/seeker/Documents.tsx:79`.  
   - **Impact:** Route requires `job_seeker` and queries `WHERE id = ? AND user_id = ?`, returning 403 to employers. Frontend also bypasses `VITE_API_BASE_URL` via raw `fetch('/api/documents/...')`, failing in cross-origin production.
3. **`BUG-03` — `PATCH /api/employer/jobs/:id` wipes omitted fields, resets currency, blocks `closed`/`archived`**  
   - **Location:** `backend/src/modules/jobs/jobs.service.ts:215-233`, `backend/src/modules/jobs/jobs.schemas.ts:17-22`; `frontend/src/pages/employer/JobEditor.tsx:95,282-290`.  
   - **Impact:** Partial `PATCH` writes `NULL` into omitted nullable columns and resets `salaryCurrency` to `'NGN'`. Employers cannot close or archive jobs via API or UI.
4. **`BUG-04` — `PATCH /api/profile/*/:id` lacks validation and fails on partial updates**  
   - **Location:** `backend/src/modules/profile/profile.routes.ts:28`, `backend/src/modules/profile/profile.service.ts:176-312`.  
   - **Impact:** Missing `validate()` middleware; partial payloads pass `undefined` to `mysql2` (500 crash) or overwrite optional fields with `NULL`.

### High
5. **`BUG-05` — `expiresAt` ISO timestamp crashes MySQL `DATETIME` and breaks `datetime-local` input**  
   - **Location:** `backend/src/modules/jobs/jobs.schemas.ts:19`, `jobs.service.ts:202,230`, `frontend/src/pages/employer/JobEditor.tsx:96,139`.
6. **`BUG-06` — `listEmployerJobs` hardcodes `applicantCount: 0`**  
   - **Location:** `backend/src/modules/jobs/jobs.service.ts:159-162`, `frontend/src/pages/employer/Jobs.tsx:135`.
7. **`BUG-07` — `SeekerDashboard` caps total application count at 5**  
   - **Location:** `frontend/src/pages/seeker/Dashboard.tsx:56,89` (uses `applications.length` from `limit=5` instead of `meta.total`).
8. **`BUG-08` — Company name missing on `SavedJobs` and `CompanyProfile` job cards**  
   - **Location:** `backend/src/modules/applications/applications.service.ts:310-319`, `backend/src/modules/jobs/jobs.service.ts:271-276`, `frontend/src/components/JobCard.tsx:14`.

### Medium / Low
9. **`BUG-09` — Employer registration leaves `company_slug` `NULL` & slug deduplication collides** (`auth.service.ts:59-62`, `employer.service.ts:55-57`, `jobs.service.ts:189-191`).
10. **`BUG-10` — Expired jobs still fetchable/applicable; unpublished company profiles fetchable by slug** (`jobs.service.ts:122-137,262-269`, `applications.service.ts:87-92`).
11. **`BUG-11` — `listSeekerApplications` ignores `search` query param** (`applications.service.ts:131-145`).
12. **`BUG-12` — `JobCard` displays `"On site"` when `work_mode` is `null`** (`JobCard.tsx:17-19`).
13. **`BUG-13` — `JobDetail.tsx` ignores AI structured `match` payload, wipes prior analysis on tailor/cover-letter, and checks first CV instead of `is_primary_cv`** (`JobDetail.tsx:146,165-195`).
14. **`BUG-14` — `Jobs.tsx` filter form out of sync with URL `searchParams`; `EmployerApplicants` un-debounced + dead `submitSearch`** (`Jobs.tsx:35-40`, `EmployerApplicants.tsx:59-80`).
15. **`BUG-15` — EmptyState shown simultaneously under error Alert; `EmployerJobEditor` renders blank edit form on non-404 error** (`Applications.tsx:102-110`, `Jobs.tsx:108-118`, `Applicants.tsx:114-122`, `Documents.tsx:169-178`, `Home.tsx:116-143`, `JobEditor.tsx:98-104`).
16. **`BUG-16` — `auth.test.ts:61-64` test assertion tests with the same secret and asserts `.not.toThrow()` instead of verifying invalid-secret rejection.**

---

## 4. Security Findings Summary

| ID | Severity | Finding | Location | Remediation |
|---|---|---|---|---|
| `SEC-01` | Critical | Hardcoded `'dev-secret-change-me'` JWT secret fallback in production | `backend/src/config/env.ts:37` | Require `JWT_SECRET` (min 32 chars) when `NODE_ENV === 'production'`. |
| `SEC-02` | High | Upload `fileFilter` trusts `file.mimetype` with no extension allowlist; Zod validation runs post-disk-write; download headers lack `nosniff` and `\r\n` sanitization | `backend/src/middleware/upload.ts:20-38`, `documents.controller.ts:31,39-43` | Enforce extension + MIME + magic-byte checks (`.pdf`, `.doc`, `.docx`); delete temp file if validation fails; sanitize `Content-Disposition` filename; add `X-Content-Type-Options: nosniff`. |
| `SEC-03` | High | `resolveStoredFile` path-traversal prefix check lacks trailing separator | `backend/src/utils/storage.ts:6-12` | Use `path.resolve(uploadDir, path.basename(filePath))` and verify `full.startsWith(uploadDir + path.sep)`. |
| `SEC-04` | High | `getApplicantDetail` exposes all seeker `documents` rows to employer rather than only the document attached to the application | `backend/src/modules/applications/applications.service.ts:239,254` | Return only the application's attached `document_id` (and enforce same check on download). |
| `SEC-05` | Medium | `verifyToken` lacks `algorithms: ['HS256']` & role validation; `authenticate` ignores `users.is_active`; `changePassword` does not invalidate active tokens | `backend/src/middleware/auth.ts:23-53`, `auth.service.ts:102-114` | Pin `HS256`; verify active status (or `token_version` / `password_changed_at`); invalidate old JWTs on password change. |
| `SEC-06` | Medium | URL fields (`website`, `linkedinUrl`, `websiteUrl`, `credentialUrl`) allow `javascript:` URIs | `employer.schemas.ts:7`, `profile.schemas.ts:20-21,64` | Enforce `http:` / `https:` protocol in Zod and frontend link rendering. |
| `SEC-07` | Medium | Unescaped `LIKE` wildcards (`%`, `_`) in search queries | `jobs.service.ts:44-58`, `applications.service.ts:199-203` | Escape `\`, `%`, `_` in search strings before binding `LIKE`. |
| `SEC-08` | Medium | Production 500 errors silently swallowed (no server log); DB/Multer errors leak as generic 500s | `backend/src/middleware/error.ts:35-53` | Log 500s in all environments (redacting secrets); map `ER_DUP_ENTRY` -> 409, `ER_TRUNCATED_WRONG_VALUE` -> 400, Multer errors -> 400. |
| `SEC-09` | Medium | Missing `helmet` security headers & auth/AI rate limiting | `backend/src/app.ts:13-38` | Add `helmet` and rate limits on `/api/auth/*` and `/api/ai/*`. |
| `SEC-10` | Medium | `tailorCv` parses unvalidated LLM JSON; `llm.ts` has no fetch timeout; `analyzeJob` queries DB before checking `assertConfigured()` | `backend/src/modules/ai/ai.service.ts:60-69,128-143`, `backend/src/utils/llm.ts:63-96` | Call `assertConfigured()` first; add `AbortController` timeout + `502` error mapping; validate tailored CV JSON with Zod before PDF generation. |

---

## 5. Rebrand Checklist ("ActiveJobz" -> "Active Jobs Zone")

- **Frontend:** `frontend/package.json:2`, `frontend/index.html:6-7`, `frontend/src/components/Navbar.tsx:46-47` (`AJZ` badge + `Active Jobs Zone`), `frontend/src/components/Footer.tsx:5`, `frontend/src/pages/Home.tsx:66`, `frontend/src/pages/auth/Login.tsx:37,72`, `frontend/src/pages/auth/Register.tsx:82`, plus per-route `document.title`.
- **Backend & DB:** `backend/package.json:2,6`, `backend/.env.example:11`, `db/migrations/001_init.sql:1` (keep `localStorage` keys / `DB_NAME` compatibility notes so live DB/sessions are not broken).
- **Docs & Tests:** `README.md`, `docs/proposal.md`, `docs/api-endpoints.md`, `docs/database-schema.md`, `docs/wireframes.md`, `tests/activejobz.postman_collection.json`.
- **Where short form `"AJZ"` / `"ActiveJobz"` stays:** Navbar monogram badge (`AJZ`), internal `localStorage` keys (`activejobz_token`, `activejobz_user`) to preserve active sessions, live Render URL (`activejobz.onrender.com`), and existing live Railway DB name.
