# Active Jobs Zone — Project Proposal

**Project**: TECH4YOUTH Full-Stack Capstone - Project 4: Job Recruitment and Application Platform
**Product name**: Active Jobs Zone
**Version**: 2.0 (capstone alignment + AI discovery)
**Date**: 2026-12-05

## 1. Purpose

Active Jobs Zone is a recruitment platform that connects employers with job seekers. Employers publish
vacancies and manage the hiring pipeline; job seekers build structured CV profiles, upload
supporting documents, search and filter vacancies, and track the status of every application.

The platform keeps the AI assistance of the original product (CV tailoring, cover-letter
drafting, job match analysis) as an optional layer, but the recruitment workflow is the core.

## 2. Problem statement

- Job seekers scatter applications across email, WhatsApp and job boards, with no single place
  to track status, and re-enter the same profile information for every application.
- Employers receive unstructured applications (PDF in email, messy filenames) and have no simple
  pipeline to review, shortlist and reject candidates.
- CV writing and tailoring is a repeated, time-consuming task that discourages applying to
  well-matched roles.

## 3. Objectives

1. Provide a single platform where employers post vacancies and job seekers apply.
2. Give job seekers a structured, reusable CV profile and document vault.
3. Support discovering vacancies through search and filtering.
4. Give employers a review workflow with a clear application status lifecycle.
5. Preserve AI-assisted CV tailoring, cover-letter drafting and job match analysis.
6. Meet the TECH4YOUTH minimum requirements: authentication, role authorization, MySQL
   persistence, CRUD, REST API, validation, search/filtering, responsive UI, protected routes,
   error handling, loading and empty states, dashboard, deployment and documentation.

## 4. Target users and roles

| Role | Description | Primary goals |
| --- | --- | --- |
| `job_seeker` | A person looking for work | Build a profile, upload documents, find and apply to jobs, track applications |
| `employer` | A hiring manager or recruiter | Post vacancies, review applicants, progress or reject candidates |

Guests can browse published jobs and company profiles but cannot apply.

## 5. Scope

### In scope
- Job seeker registration, login and profile management
- CV profile sections: personal info, education, experience, skills, certifications, referees
- Document vault (upload, list, download, delete)
- Employer registration, login and company profile management
- Job listing create, edit, publish, close, archive
- Job search and filtering (keyword, location, job type, work mode, employer)
- Job applications with CV and cover letter
- Employer applicant review and status updates with notes
- Application status history
- Saved jobs (watchlist)
- AI: CV tailoring, cover-letter drafting, job match analysis (optional, provider-agnostic)
- Responsive UI, loading/empty/error states, protected routes
- MySQL schema, seed data, tests, deployment, documentation

### Included extensions
- Tiered AI job discovery across ATS company boards (`treg` catalog) and market boards
- Subscription tiers & checkout via Paystack (`Free`, `Pro`, `Premium`)

### Out of scope (this phase)
- Real-time chat between employer and candidate
- Email/SMS notifications (status history covers audit)
- Multi-tenant organisation management beyond a single employer profile per account

## 6. Feature list

### F1 Authentication and roles
- F1.1 Register as job seeker or employer
- F1.2 Email + password login
- F1.3 JWT session with role claim
- F1.4 Protected routes and role guards (frontend) + middleware (backend)
- F1.5 Change password

### F2 Job seeker profile and CV
- F2.1 Personal information
- F2.2 Education records (add, edit, delete, reorder)
- F2.3 Work experience (add, edit, delete, reorder)
- F2.4 Skills with level and years
- F2.5 Certifications
- F2.6 Referees
- F2.7 Profile headline, summary, links, location

### F3 Document vault
- F3.1 Upload PDF/DOC/DOCX/PNG/JPG with size and type validation
- F3.2 List documents with kind, size and uploaded date
- F3.3 Download and delete documents
- F3.4 Mark a document as the primary CV

### F4 Job discovery
- F4.1 Public job list with pagination
- F4.2 Keyword search across title, description, company
- F4.3 Filters: location, job type, work mode, employer
- F4.4 Job detail page with company summary
- F4.5 Save / unsave a job (watchlist)

### F5 Applications
- F5.1 Apply to a job with primary CV + cover letter
- F5.2 Prevent duplicate applications for the same job
- F5.3 Seeker application list with current status
- F5.4 Application detail with status history
- F5.5 Withdraw an application (optional, see risks)

### F6 Employer workspace
- F6.1 Company profile management
- F6.2 Job listing CRUD and publish/close/archive
- F6.3 Applicant list per job with filters (status, keyword)
- F6.4 Applicant detail: profile, CV, documents, cover letter, match analysis
- F6.5 Update application status with a note
- F6.6 Status history audit trail

### F7 AI assistance
- F7.1 Tailor CV to a job description (returns suggested content, stored as a document)
- F7.2 Draft a cover letter for a job
- F7.3 Job match analysis (skills, experience, location, keywords, score)
- F7.4 Provider-agnostic client: LongCat default, Gemini/OpenAI selectable
- F7.5 Graceful degradation when no LLM key is configured

### F8 Platform
- F8.1 Responsive layout (mobile, tablet, desktop)
- F8.2 Loading, empty and error states on every data view
- F8.3 Form validation (client and server)
- F8.4 Seed data for demo accounts, companies and jobs

## 7. Non-functional requirements

- **Security**: bcrypt password hashing, JWT with expiry, role checks on every protected
  endpoint, parameterized SQL only, upload type/size validation, no secrets in the repository.
- **Performance**: indexed search columns, pagination on all list endpoints, connection pooling.
- **Usability**: responsive down to 360px, accessible form labels, clear feedback on every action.
- **Maintainability**: layered backend (routes, controllers, services, models), typed frontend,
  SQL migrations and seed scripts.
- **Deployment**: containerless Node build on Render, managed MySQL, environment-based config.

## 8. Success criteria

- A job seeker can register, complete a profile, upload a CV, find a job, apply, and see the
  resulting status.
- An employer can register, create a company profile, post a job, review applicants, and change
  an application status.
- All data is persisted in MySQL and survives a server restart.
- The deployed application works end to end on mobile and desktop.