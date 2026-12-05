# Active Jobs Zone — Job Recruitment & Application Platform

**Active Jobs Zone** is an AI-assisted full-stack recruitment and career discovery platform connecting employers with job seekers. Employers publish vacancies and manage their hiring pipeline; job seekers build structured CV profiles, upload supporting documents, search employer vacancies, track applications, use AI to tailor CVs and cover letters, and discover opportunities across tracked company ATS boards and market-wide job feeds.

This repository is the TECH4YOUTH Full-Stack Capstone implementation of **Project 4: Job Recruitment and Application Platform**, built on the prescribed React + React Router + Node.js/Express + MySQL stack.

## Live deployment

- **Frontend:** https://activejobz.onrender.com
- **Backend API:** https://activejobz-backend.onrender.com/api

## Roles

| Role | Purpose |
| --- | --- |
| `job_seeker` | Builds a CV profile, uploads documents, searches and applies to jobs, tracks company ATS boards & AI discovery |
| `employer` | Manages a company profile, posts/closes/archives vacancies, reviews and progresses applicants |

## Tech stack

- **Frontend:** React 18, React Router 6, Vite 5, TypeScript, Tailwind CSS 3
- **Backend:** Node.js, Express 4, TypeScript (ESM)
- **Database:** MySQL 8 via `mysql2` (parameterized SQL, additive migrations)
- **Auth:** JWT (`HS256`) + bcrypt + session revocation (`user_security_state`)
- **AI & Job Discovery:** Provider-agnostic LLM client (LongCat by default, Gemini/OpenAI selectable) + `treg` catalog client for ATS boards & market job search
- **Billing:** Paystack subscriptions & HMAC-SHA512 webhooks (`Free`, `Pro`, `Premium`)
- **Testing:** Vitest unit & Express integration tests, Postman collection
- **Deployment:** Render (static frontend + backend web service + managed MySQL + scheduled `/api/sync/run` cron)

## Features

### Job seeker
- Register / log in / log out / change password
- Structured CV profile: personal info, education, experience, skills, certifications, referees
- Document vault: upload (PDF/DOC/DOCX/PNG/JPG with extension + magic-byte validation), download, set primary CV, delete
- Search and filter employer vacancies (keyword, location, job type, work mode, employer)
- Apply to a job with a CV and cover letter; track application status and history; withdraw applications
- Save jobs to a watchlist
- **AI Assistants (LongCat):** match analysis, tailored CV PDF generation, cover-letter drafting
- **Tiered AI Job Discovery (`/discover`) & Billing (`/billing`):**
  - Capture job search interests (target roles, skills, locations, work modes, salary band) in MySQL
  - **Free ("Company Tracker"):** follow up to 10 company career boards (Greenhouse, Ashby, SmartRecruiters, Lever, Workable), daily refresh, 5 weekly teaser market searches
  - **Pro ("Market Search"):** unlimited company trackers, daily flat-rate market search (`crawl4ai` RemoteOK, Indeed, WeWorkRemotely, HN Hiring)
  - **Premium ("Priority"):** Pro + LinkedIn global (`anyapi.linkedin.search.jobs`) & broad company search (`treg.companies.jobs.search`), 2x daily refresh, LongCat AI ranking
  - Cost guardrails: per-user daily cap, global daily cap, per-provider caps, SHA-256 `search_cache`, kill switch

### Employer
- Register / log in / change password
- Company profile: name, industry, size, website, location, description, publish toggle
- Create, edit, publish, close, archive, and delete job listings
- Review applicants: structured profile, attached CV download, cover letter, match breakdown
- Progress applicants through statuses with notes (`submitted`, `under_review`, `shortlisted`, `rejected`, `hired`)
- Search and filter applicants

## Repository structure

```
activejobz/
├── frontend/            # React + Vite + React Router (TypeScript)
├── backend/             # Express + MySQL (TypeScript, ESM)
│   ├── src/modules/     # auth, profile, documents, jobs, applications, employer, ai, interests, billing, external-jobs
│   └── tests/           # Vitest unit + integration tests
├── db/
│   ├── migrations/      # Additive idempotent SQL migrations (001_init.sql, 002_ai_search_and_subscriptions.sql)
│   └── rollbacks/       # Manual rollback SQL scripts
├── docs/                # Proposal, wireframes, schema design, API reference
├── tests/               # Postman collection
├── AUDIT.md             # Alignment, bug, and security audit report
└── legacy/              # Archived prior implementation (do not modify)
```

## Setup

### 1. Database

Create the database, then run the idempotent migrations and optional demo seed from `backend/`:

```bash
mysql -u root -p -e "CREATE DATABASE activejobz CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
cd backend
npm run migrate   # applies db/migrations/*.sql
npm run seed      # inserts demo accounts + sample jobs if users table is empty
```

### 2. Backend

```bash
cd backend
cp .env.example .env
# Edit .env with MySQL, JWT_SECRET, LLM_*, PAYSTACK_SECRET_KEY, TREG_TOKEN, CRON_SECRET
npm ci
npm run dev
```

API base URL: `http://localhost:5000/api`

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

App URL: `http://localhost:5173`

## Environment variables

See `backend/.env.example` and `frontend/.env.example`. Never commit real credentials or `.env` files.

- **Required in production:** `DB_*`, `JWT_SECRET` (>= 32 chars), `CLIENT_URL`
- **AI assistants:** `LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` (returns `503` if unset)
- **Paystack billing:** `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET` (optional fallback to `PAYSTACK_SECRET_KEY`), `PAYSTACK_CURRENCY=NGN`, `PAYSTACK_PRO_AMOUNT_KOBO`, `PAYSTACK_PREMIUM_AMOUNT_KOBO`
- **AI job discovery & cron:** `TREG_TOKEN`, `TREG_BASE_URL=https://treg.to`, `TREG_ROUTE_MAX_COST_USD=0.02`, `TREG_USER_DAILY_CAP_MICRO=5000`, `TREG_GLOBAL_DAILY_CAP_MICRO=100000`, `TREG_KILL_SWITCH=false`, `CRON_SECRET`

## Scripts

Backend (`backend/`):

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the API with hot reload (`tsx watch`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled server (`node dist/server.js`) |
| `npm run typecheck` | Type-check without emitting |
| `npm run migrate` / `migrate:node` | Apply `db/migrations/*.sql` |
| `npm run seed` / `seed:node` | Insert demo accounts and sample jobs (only when empty) |
| `npm test` | Run Vitest unit & integration suite |

Frontend (`frontend/`): `npm run dev`, `npm run typecheck`, `npm run build`, `npm run preview`.

## Demo accounts

Seeded by `npm run seed` (password `Demo@1234`):

- Employers: `employer1@example.com`, `employer2@example.com`
- Job seekers: `seeker1@example.com` ... `seeker4@example.com`

## Testing & Verification

- `cd backend && npm ci && npm run typecheck && npm run build && npm test`
- `cd frontend && npm ci && npm run typecheck && npm run build`
- `tests/activejobz.postman_collection.json` covers the complete API. Set `baseUrl` and run Login requests to populate `seekerToken` and `employerToken`.

## Deployment & Scheduled Sync (Render)

- **Static site (`frontend`):** rootDir `frontend`, publish `dist`, `VITE_API_BASE_URL=https://activejobz-backend.onrender.com/api`
- **Web service (`backend`):** rootDir `backend`, build `npm ci && npm run build && npm run migrate:node`, start `npm start`
- **Cron job:** schedule `POST https://activejobz-backend.onrender.com/api/sync/run` daily (or 2x daily) with header `X-Cron-Secret: <CRON_SECRET>`.

## Documentation

- [AUDIT.md](AUDIT.md) — Alignment, bug & security audit
- [docs/proposal.md](docs/proposal.md) — Problem, objectives, users, scope
- [docs/wireframes.md](docs/wireframes.md) — Screen designs and user journeys
- [docs/database-schema.md](docs/database-schema.md) — Tables, keys, relationships
- [docs/api-endpoints.md](docs/api-endpoints.md) — API reference
