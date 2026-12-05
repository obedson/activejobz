# ActiveJobz - Job Recruitment & Application Platform

AI-assisted recruitment platform connecting employers with job seekers. Employers post
vacancies and review applicants; job seekers build rich CV profiles, upload documents,
search vacancies, track applications, and use AI to tailor a CV or draft a cover letter
for a specific job.

This repository is the TECH4YOUTH Full-Stack Capstone implementation of
**Project 4: Job Recruitment and Application Platform**, built on the prescribed
React + React Router + Node.js/Express + MySQL stack.

## Roles

| Role | Purpose |
| --- | --- |
| `job_seeker` | Builds a CV profile, uploads documents, searches and applies to jobs |
| `employer` | Manages a company profile, posts vacancies, reviews and progresses applicants |

## Tech stack

- **Frontend**: React 18, React Router, Vite, TypeScript, Tailwind CSS
- **Backend**: Node.js, Express, TypeScript (ESM)
- **Database**: MySQL 8 via `mysql2`
- **Auth**: JWT + bcrypt
- **AI**: provider-agnostic LLM client (LongCat by default, Gemini/OpenAI selectable)
- **Storage**: local disk in development, S3-compatible in production
- **Testing**: Vitest unit tests, Postman collection
- **Deployment**: Render (frontend static site + backend web service + managed MySQL)

## Features

### Job seeker
- Register / log in with role selection
- CV profile: personal info, education, experience, skills, certifications, referees
- Document vault: upload and manage CV and supporting documents
- Search and filter vacancies (keyword, location, job type, work mode, employer)
- Apply to a job with a CV and cover letter
- Track application status and history
- Save jobs to a watchlist
- AI: tailor CV to a job, generate a cover letter, view a job match analysis

### Employer
- Register / log in
- Company profile: name, industry, size, website, location, description, logo
- Create, edit, publish, close and archive job listings
- Review applicants: CV, documents, cover letter, match analysis
- Progress applicants through statuses with a note (submitted, under review,
  shortlisted, rejected, hired)
- Search and filter applicants

## Repository structure

```
activejobz/
├── frontend/            # React + Vite + React Router (TypeScript)
├── backend/             # Express + MySQL (TypeScript, ESM)
│   └── src/
│       ├── modules/     # auth, profile, documents, jobs, applications, employer, ai
│       ├── db/          # migrate.ts, seed.ts
│       └── ...
├── db/
│   └── migrations/      # SQL schema migrations
├── docs/                # Proposal, wireframes, schema design, API docs
├── tests/               # Postman collection
└── legacy/              # Original Next.js + FastAPI implementation (reference only)
```

## Prerequisites

- Node.js 20 or newer
- npm
- MySQL 8 or newer (local, Docker, or managed)

## Setup

### 1. Database

Create the database, then run the migration and seed from the backend:

```bash
mysql -u root -p -e "CREATE DATABASE activejobz CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
cd backend
npm run migrate   # applies db/migrations/*.sql
npm run seed      # demo accounts + sample jobs (skipped if users already exist)
```

### 2. Backend

```bash
cd backend
cp .env.example .env
# edit .env with your MySQL and LLM credentials
npm install
npm run dev
```

API base URL: http://localhost:5000/api

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

App URL: http://localhost:5173

## Environment variables

See `backend/.env.example` and `frontend/.env.example`. Never commit real credentials.

The AI endpoints return `503` until an LLM provider is configured
(`LLM_PROVIDER`, plus the matching base URL / API key / model).

## Scripts

Backend (`backend/`):

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the API with hot reload (tsx watch) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server |
| `npm run typecheck` | Type-check without emitting |
| `npm run migrate` | Apply SQL migrations |
| `npm run seed` | Insert demo accounts and sample jobs |
| `npm test` | Run the Vitest suite |

Frontend (`frontend/`): `npm run dev`, `npm run build`, `npm run preview`.

## Demo accounts

Seeded by `npm run seed` (password `Demo@1234`):

- Employers: `employer1@example.com`, `employer2@example.com`
- Job seekers: `seeker1@example.com` ... `seeker4@example.com`

## Testing

- `cd backend && npm test` runs the Vitest unit tests (schemas, JWT, pagination,
  match scoring, LLM client).
- `tests/activejobz.postman_collection.json` covers the full API. Import it into Postman,
  set `baseUrl`, then run the two login requests to populate `seekerToken` / `employerToken`.

## Deployment

Render: one static site for `frontend/`, one web service for `backend/`, and a managed
MySQL instance. Set the variables from `backend/.env.example` in the Render dashboard and
point `CLIENT_URL` at the deployed frontend origin. Run `npm run migrate` and
`npm run seed` against the managed database before accepting traffic.

## Documentation

- `docs/proposal.md` - problem, objectives, users, scope, feature list
- `docs/wireframes.md` - low-fidelity screen designs and user journeys
- `docs/database-schema.md` - tables, key fields, relationships
- `docs/api-endpoints.md` - API reference

## License

The legacy codebase was MIT-licensed. Add a `LICENSE` file before public release.