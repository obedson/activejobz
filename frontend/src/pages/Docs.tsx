import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import Icon from '../components/Icon';
import { usePageTitle } from '../lib/useTitle';

interface NavItem {
  id: string;
  label: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV: NavGroup[] = [
  {
    title: 'Start',
    items: [
      { id: 'overview', label: 'Overview' },
      { id: 'getting-started', label: 'Getting Started' },
    ],
  },
  {
    title: 'Product',
    items: [
      { id: 'features', label: 'Features' },
      { id: 'user-journeys', label: 'User Journeys' },
      { id: 'plans', label: 'Plans & Billing' },
    ],
  },
  {
    title: 'Technical',
    items: [
      { id: 'technology-stack', label: 'Technology Stack' },
      { id: 'database', label: 'Database Design' },
      { id: 'api-reference', label: 'API Reference' },
      { id: 'security', label: 'Authentication & Security' },
      { id: 'testing', label: 'Testing' },
      { id: 'deployment', label: 'Deployment & Configuration' },
    ],
  },
];

const SECTION_IDS = NAV.flatMap((group) => group.items.map((item) => item.id));

const SETUP_COMMANDS = `# 1. Create the database
mysql -u root -p -e "CREATE DATABASE activejobz CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 2. Backend
cd backend
cp .env.example .env          # Windows: Copy-Item .env.example .env
npm ci
npm run migrate               # applies db/migrations/*.sql
npm run seed                  # demo accounts + sample jobs
npm run dev                   # API on http://localhost:5000/api

# 3. Frontend
cd frontend
cp .env.example .env          # Windows: Copy-Item .env.example .env
npm ci
npm run dev                   # App on http://localhost:5173`;

const TEST_COMMANDS = `cd backend
npm ci
npm run typecheck
npm run build
npm test

cd frontend
npm ci
npm run typecheck
npm run build`;

const SMOKE_COMMANDS = `BASE=http://localhost:5000/api

# Health (public)
curl -s $BASE/health

# Public job search (no auth)
curl -s "$BASE/jobs?page=1&limit=5"

# Log in as a seeded candidate and capture the token
TOKEN=$(curl -s -X POST $BASE/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email":"seeker1@example.com","password":"Demo@1234"}' | jq -r .token)

# Candidate profile (requires the job_seeker role)
curl -s $BASE/profile -H "Authorization: Bearer $TOKEN"

# Employer token used on a candidate route -> 403
EMP=$(curl -s -X POST $BASE/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email":"employer1@example.com","password":"Demo@1234"}' | jq -r .token)
curl -s -o /dev/null -w "%{http_code}\\n" $BASE/profile -H "Authorization: Bearer $EMP"`;

const RELATIONSHIPS = `users 1--1 job_seeker_profiles
users 1--1 employer_profiles
job_seeker_profiles 1--* education | experience | skills | certifications | referees
users 1--* documents
employer_profiles 1--* job_listings
job_listings 1--* applications
users 1--* applications            (seeker)
applications 1--* application_status_history
users *--* job_listings            (saved_jobs)`;

function C({ children }: { children: ReactNode }) {
  return <code className="doc-inline-code">{children}</code>;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="doc-section">
      <h2 className="doc-h2">{title}</h2>
      {children}
    </section>
  );
}

function H3({ children }: { children: ReactNode }) {
  return <h3 className="doc-h3">{children}</h3>;
}

function P({ children }: { children: ReactNode }) {
  return <p className="doc-p">{children}</p>;
}

function UL({ items }: { items: ReactNode[] }) {
  return (
    <ul className="doc-ul">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function OL({ items }: { items: ReactNode[] }) {
  return (
    <ol className="doc-ol">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ol>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="doc-code">{children}</pre>;
}

function DataTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="doc-table-wrap">
      <table className="doc-table">
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell}>{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div className="doc-note">
      <Icon name="info" className="mt-0.5 shrink-0 text-[18px]" />
      <div>{children}</div>
    </div>
  );
}

export default function Docs() {
  usePageTitle('Documentation');
  const [active, setActive] = useState(SECTION_IDS[0]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0 },
    );
    for (const id of SECTION_IDS) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <div>
      <section className="border-b border-outline-variant bg-gradient-to-b from-surface-container-lowest via-background to-surface-container-low/70">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-fixed px-3 py-1 text-xs font-semibold text-on-primary-fixed">
              <Icon name="menu_book" className="text-[14px]" />
              Documentation
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
              Active Jobz platform guide
            </h1>
            <p className="mt-4 text-base leading-7 text-on-surface-variant">
              What the platform does, who it serves, and how it is built. Use this page to onboard, to run the
              application locally, and to work with the API and database directly.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a href="#getting-started" className="btn-primary">
                Get started
                <Icon name="arrow_forward" className="text-[18px]" />
              </a>
              <a href="#api-reference" className="btn-secondary">
                API reference
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="doc-layout">
          <aside className="doc-sidebar" aria-label="Documentation">
            <div className="doc-sidebar-inner">
              {NAV.map((group) => (
                <div key={group.title} className="doc-nav-group">
                  <p className="doc-nav-group-title">{group.title}</p>
                  <nav className="flex flex-col gap-0.5">
                    {group.items.map((item) => (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        className={active === item.id ? 'doc-nav-link doc-nav-link-active' : 'doc-nav-link'}
                      >
                        {item.label}
                      </a>
                    ))}
                  </nav>
                </div>
              ))}
            </div>
          </aside>

          <div className="min-w-0 max-w-3xl">
            <div className="mb-8 flex gap-2 overflow-x-auto pb-1 lg:hidden">
              {NAV.flatMap((group) => group.items).map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={
                    active === item.id
                      ? 'shrink-0 rounded-full bg-primary-fixed px-3 py-1 text-xs font-semibold text-on-primary-fixed'
                      : 'shrink-0 rounded-full bg-surface-container-low px-3 py-1 text-xs font-medium text-on-surface-variant'
                  }
                >
                  {item.label}
                </a>
              ))}
            </div>

            <Section id="overview" title="Overview">
              <P>
                Active Jobz is a recruitment and career-discovery platform that connects employers with job
                seekers. Employers publish vacancies and manage the hiring pipeline. Job seekers build a
                structured profile, keep their documents in one place, search and apply to vacancies, and track
                the status of every application.
              </P>
              <H3>Problem</H3>
              <UL
                items={[
                  'Candidates spread applications across email, WhatsApp and job boards, with no single place to track status, and re-enter the same profile details for every application.',
                  'Employers receive unstructured applications and have no simple pipeline to review, shortlist and reject candidates.',
                  'Tailoring a CV to a role is repeated, time-consuming work that discourages applying to well-matched positions.',
                ]}
              />
              <H3>Objectives</H3>
              <OL
                items={[
                  'Provide one platform where employers post vacancies and candidates apply.',
                  'Give candidates a structured, reusable profile and a document vault.',
                  'Support finding vacancies through search and filtering.',
                  'Give employers a review workflow with a clear application status lifecycle.',
                  'Keep AI-assisted CV tailoring, cover-letter drafting and match analysis as an optional layer.',
                ]}
              />
              <H3>Who it serves</H3>
              <DataTable
                head={['Role', 'Description', 'Primary goals']}
                rows={[
                  ['Guest', 'Visitor who is not signed in', 'Browse published jobs and company profiles'],
                  ['job_seeker', 'A person looking for work', 'Build a profile, upload documents, find and apply to jobs, track applications'],
                  ['employer', 'A hiring manager or recruiter', 'Post vacancies, review applicants, progress or reject candidates'],
                ]}
              />
              <H3>Live endpoints</H3>
              <UL
                items={[
                  <>Web application: <C>https://activejobz.onrender.com</C></>,
                  <>API base URL: <C>https://activejobz-backend.onrender.com/api</C></>,
                ]}
              />
            </Section>

            <Section id="getting-started" title="Getting Started">
              <P>
                Create an account at <C>/register</C> and choose the candidate or employer path. Browsing jobs and
                company profiles does not require an account; applying and posting do.
              </P>
              <H3>Demo accounts</H3>
              <P>
                The seed script inserts demo accounts with the password <C>Demo@1234</C>.
              </P>
              <DataTable
                head={['Role', 'Email']}
                rows={[
                  ['Job seeker', <span><C>seeker1@example.com</C> through <C>seeker4@example.com</C></span>],
                  ['Employer', <span><C>employer1@example.com</C>, <C>employer2@example.com</C></span>],
                ]}
              />
              <H3>Candidate quick start</H3>
              <OL
                items={[
                  'Register as a candidate.',
                  'Open My Profile and add personal details, education, experience, skills, certifications and referees.',
                  'Open Documents and upload a CV (PDF, DOC, DOCX, PNG or JPG, up to 10 MB), then set it as the primary CV.',
                  'Search Find Jobs, open a vacancy and apply with your primary CV and a cover letter.',
                  'Track the status under Applications.',
                ]}
              />
              <H3>Employer quick start</H3>
              <OL
                items={[
                  'Register as an employer.',
                  'Open Company Profile and publish the company.',
                  'Post a job with a title, description, requirements, employment type, work mode, location and salary.',
                  "Open the job's Applicants view, review a candidate profile and CV, and move the application through its statuses.",
                  'Use Dashboard for counts and recent activity.',
                ]}
              />
              <H3>Run it locally</H3>
              <Code>{SETUP_COMMANDS}</Code>
              <Note>
                The backend reads its configuration from <C>backend/.env</C> and the frontend from{' '}
                <C>frontend/.env</C>. Copy the example files first and fill in the values described under{' '}
                <a href="#deployment" className="doc-link">Deployment &amp; Configuration</a>.
              </Note>
            </Section>

            <Section id="features" title="Features">
              <H3>For candidates</H3>
              <UL
                items={[
                  'Register, log in, log out, change password, and reset a password by email.',
                  'Structured profile: personal information, education, experience, skills, certifications and referees.',
                  'Document vault: upload, list, download and delete documents, and set a primary CV. Files are checked by extension, MIME type and magic bytes, with a 10 MB limit.',
                  'Job search with keyword, location, city, employment type, work mode and employer filters.',
                  'Applications with a CV and cover letter, duplicate prevention, status history and withdrawal.',
                  'A saved-jobs watchlist.',
                  'AI assistants: match analysis, a tailored CV saved as a document, and cover-letter drafting.',
                ]}
              />
              <H3>For employers</H3>
              <UL
                items={[
                  'Company profile with name, industry, size, website, location, description and a publish toggle.',
                  'Job management: create, edit, publish, close, archive and delete. Deletion is blocked once applications exist.',
                  'Applicant review with the structured profile, attached CV, cover letter and match breakdown.',
                  'A status lifecycle of submitted, under review, shortlisted, rejected and hired, with a note recorded on every change.',
                  'Applicant search and filters by status and keyword.',
                ]}
              />
              <H3>AI job discovery</H3>
              <P>
                Candidates can follow company career boards and run market-wide searches. Access is tiered; see{' '}
                <a href="#plans" className="doc-link">Plans &amp; Billing</a> for the limits of each tier.
              </P>
              <H3>Platform-wide behaviour</H3>
              <UL
                items={[
                  'Responsive layout that works on mobile, tablet and desktop.',
                  'Loading, empty and error states on every data view.',
                  'Validation on both the client and the server.',
                  'Role-based protected routes in the UI and role middleware on protected endpoints.',
                ]}
              />
            </Section>

            <Section id="user-journeys" title="User Journeys">
              <H3>Candidate</H3>
              <OL
                items={[
                  'Register and confirm the account details.',
                  'Complete the profile so the CV and match analysis have data to work with.',
                  'Upload a CV and mark it as primary.',
                  'Search or use AI discovery to find a suitable vacancy.',
                  'Apply with the primary CV and a short cover letter.',
                  'Watch the status move from submitted to a final decision, and respond if the employer shortlists.',
                ]}
              />
              <H3>Employer</H3>
              <OL
                items={[
                  'Register and create a company profile, then publish it.',
                  'Post a vacancy with clear requirements and an approval workflow.',
                  'Receive applications and open the applicant list for the vacancy.',
                  'Review a candidate profile, CV and match breakdown.',
                  'Move the application through the statuses and record a note for the candidate.',
                  'Archive the vacancy once the role is filled.',
                ]}
              />
              <H3>Guest</H3>
              <UL
                items={[
                  'Browse published jobs and company profiles.',
                  'Open a job to read the full description and requirements.',
                  'Register to apply, save jobs or track companies.',
                ]}
              />
            </Section>

            <Section id="plans" title="Plans & Billing">
              <P>
                Plans apply to candidate accounts and control AI job discovery. Billing is handled by Paystack.
              </P>
              <DataTable
                head={['Plan', 'Price', 'Company trackers', 'Market search', 'Refresh']}
                rows={[
                  [<C>free</C>, 'Free', 'Up to 10 companies', '5 teaser searches per week', 'Daily'],
                  [<C>pro</C>, '₦5,000 / month', 'Unlimited', 'Daily market-wide search', 'Daily'],
                  [<C>premium</C>, '₦15,000 / month', 'Unlimited', 'LinkedIn global and broad company search', 'Twice daily'],
                ]}
              />
              <UL
                items={[
                  'Checkout starts a Paystack hosted payment; the subscription is confirmed by a signed webhook.',
                  'Candidates can downgrade to Free at any time from Plans & Billing.',
                  'Free candidates can still use the core profile, applications and AI match tools.',
                ]}
              />
            </Section>

            <Section id="technology-stack" title="Technology Stack">
              <DataTable
                head={['Layer', 'Technology', 'Notes']}
                rows={[
                  ['Frontend', 'React 18, React Router 6, Vite 5, TypeScript, Tailwind CSS 3', 'Typed components and pages; role-based routing'],
                  ['Backend', 'Node.js, Express 4, TypeScript (ESM)', 'Layered routes, controllers, services and models'],
                  ['Database', 'MySQL 8 via mysql2', 'Parameterised SQL, additive idempotent migrations'],
                  ['Authentication', 'JWT (HS256) and bcrypt', 'Token expiry and session revocation'],
                  ['AI assistants', 'Provider-agnostic LLM client', 'LongCat by default; Gemini and OpenAI selectable'],
                  ['Job discovery', 'treg catalog client', 'Company ATS boards and market job feeds'],
                  ['Billing', 'Paystack', 'Subscriptions and HMAC-SHA512 webhooks'],
                  ['File storage', 'Local, Supabase or Cloudflare R2', 'Selected by the storage driver'],
                  ['Testing', 'Vitest', 'Unit and Express integration tests'],
                  ['Deployment', 'Render', 'Static frontend, backend web service, managed MySQL, scheduled sync'],
                ]}
              />
            </Section>

            <Section id="database" title="Database Design">
              <P>
                The database is MySQL 8 with InnoDB tables and <C>utf8mb4</C> collation. Migrations are additive and
                idempotent, and live in <C>db/migrations</C>. Reversible rollback scripts live in <C>db/rollbacks</C>.
              </P>
              <H3>Entity relationships</H3>
              <Code>{RELATIONSHIPS}</Code>
              <H3>Core tables</H3>
              <DataTable
                head={['Table', 'Key fields', 'Notes']}
                rows={[
                  [<C>users</C>, 'id, email, password_hash, role, first_name, last_name, phone, is_active', 'Single account table; role is job_seeker or employer'],
                  [<C>job_seeker_profiles</C>, 'user_id, headline, summary, location, city, country, primary_document_id', 'One profile per candidate account'],
                  [<C>employer_profiles</C>, 'user_id, company_name, company_slug, industry, company_size, is_published', 'One company profile per employer account'],
                  [<C>education</C>, 'user_id, institution, field, degree, start_date, end_date', 'Candidate CV section linked to a user'],
                  [<C>experience</C>, 'user_id, company, title, description, start_date, end_date', 'Candidate CV section linked to a user'],
                  [<C>skills</C>, 'user_id, name, level, years', 'Candidate CV section linked to a user'],
                  [<C>certifications</C>, 'user_id, name, issuer, year', 'Candidate CV section linked to a user'],
                  [<C>referees</C>, 'user_id, name, relation, email, phone', 'Candidate CV section linked to a user'],
                  [<C>documents</C>, 'id, user_id, kind, file_name, file_path, file_size, mime_type, is_primary_cv', 'Uploaded files and the primary CV flag'],
                  [<C>job_listings</C>, 'id, employer_id, title, slug, description, employment_type, work_mode, status', 'Status is draft, published, closed or archived'],
                  [<C>applications</C>, 'id, job_id, seeker_id, document_id, cover_letter, status', 'Unique per job and seeker; stores the match score'],
                  [<C>application_status_history</C>, 'application_id, status, note, changed_by', 'Audit trail for every status change'],
                  [<C>saved_jobs</C>, 'user_id, job_id', 'Candidate watchlist'],
                ]}
              />
              <H3>Search, billing and security tables</H3>
              <DataTable
                head={['Table', 'Purpose']}
                rows={[
                  [<C>user_security_state</C>, 'token_valid_after timestamp used to revoke earlier tokens on logout or password change'],
                  [<C>subscription_plans</C>, 'Plan definitions: slug, name, price, limits and feature list'],
                  [<C>user_subscriptions</C>, 'Current plan per candidate and the linked Paystack references'],
                  [<C>seeker_interests</C>, 'Target roles, skills, locations, work modes and salary band'],
                  [<C>company_trackers</C>, 'Company career boards a candidate follows, with sync state'],
                  [<C>job_source_registry</C>, 'Job feed sources, tier requirement, cost and daily call caps'],
                  [<C>external_jobs</C>, 'Cached external listings; full descriptions are not republished'],
                  [<C>sync_runs</C>, 'Scheduled and manual sync runs with counts and estimated cost'],
                  [<C>user_daily_usage</C>, 'Per-day usage counts used to enforce plan limits'],
                  [<C>search_cache</C>, 'SHA-256 keyed cache of provider responses'],
                ]}
              />
            </Section>

            <Section id="api-reference" title="API Reference">
              <H3>Base URLs</H3>
              <UL
                items={[
                  <>Development: <C>http://localhost:5000/api</C></>,
                  <>Production: <C>https://activejobz-backend.onrender.com/api</C></>,
                ]}
              />
              <H3>Conventions</H3>
              <UL
                items={[
                  <>Protected routes take <C>Authorization: Bearer &lt;token&gt;</C>.</>,
                  'Tokens are returned by register, login and password change, and expire after seven days by default.',
                  'Paginated responses return an envelope such as { jobs, meta } or { applications, meta }, where meta is { page, limit, total, totalPages }.',
                  'Errors use { error: { message, details } }.',
                  'Roles are job_seeker and employer.',
                ]}
              />
              <H3>Health</H3>
              <DataTable
                head={['Method', 'Path', 'Auth', 'Description']}
                rows={[['GET', <C>/health</C>, 'Public', 'Liveness probe returning status and time']]}
              />
              <H3>Authentication</H3>
              <DataTable
                head={['Method', 'Path', 'Auth', 'Description']}
                rows={[
                  ['POST', <C>/auth/register</C>, 'Public', 'Create an account; returns the user and a token'],
                  ['POST', <C>/auth/login</C>, 'Public', 'Log in; returns the user and a token'],
                  ['POST', <C>/auth/logout</C>, 'Any', 'Revoke the current session'],
                  ['GET', <C>/auth/me</C>, 'Any', 'Return the signed-in user'],
                  ['PATCH', <C>/auth/password</C>, 'Any', 'Change password; returns a fresh token'],
                ]}
              />
              <H3>Jobs and companies</H3>
              <DataTable
                head={['Method', 'Path', 'Description']}
                rows={[
                  ['GET', <C>/jobs</C>, 'List jobs with search, location, city, employmentType, workMode, employerId and pagination'],
                  ['GET', <C>/jobs/:id</C>, 'Job detail'],
                  ['GET', <C>/companies</C>, 'List published companies'],
                  ['GET', <C>/companies/:slug</C>, 'Company detail with its jobs'],
                ]}
              />
              <H3>Candidate profile</H3>
              <P>All profile routes require the job_seeker role. PATCH routes accept partial payloads.</P>
              <DataTable
                head={['Method', 'Path', 'Description']}
                rows={[
                  ['GET', <C>/profile</C>, 'Return the profile'],
                  ['GET', <C>/profile/completeness</C>, 'Return a completeness percentage and the missing fields'],
                  ['PUT', <C>/profile/personal</C>, 'Update personal information'],
                  ['POST / PATCH / DELETE', <C>/profile/education(/:id)</C>, 'Manage education records'],
                  ['POST / PATCH / DELETE', <C>/profile/experience(/:id)</C>, 'Manage experience records'],
                  ['POST / PATCH / DELETE', <C>/profile/skills(/:id)</C>, 'Manage skills'],
                  ['POST / PATCH / DELETE', <C>/profile/certifications(/:id)</C>, 'Manage certifications'],
                  ['POST / PATCH / DELETE', <C>/profile/referees(/:id)</C>, 'Manage referees'],
                ]}
              />
              <H3>Documents</H3>
              <P>Files are limited to PDF, DOC, DOCX, PNG and JPG, validated by extension, MIME type and magic bytes, up to 10 MB.</P>
              <DataTable
                head={['Method', 'Path', 'Auth', 'Description']}
                rows={[
                  ['GET', <C>/documents</C>, 'job_seeker', 'List the candidate documents'],
                  ['POST', <C>/documents</C>, 'job_seeker', 'Upload a file with a kind'],
                  ['GET', <C>/documents/:id/download</C>, 'Owner or employer', 'Download the file'],
                  ['POST', <C>/documents/:id/primary</C>, 'job_seeker', 'Set the primary CV'],
                  ['DELETE', <C>/documents/:id</C>, 'job_seeker', 'Delete a document'],
                ]}
              />
              <H3>Applications and saved jobs</H3>
              <DataTable
                head={['Method', 'Path', 'Description']}
                rows={[
                  ['GET', <C>/applications</C>, 'List applications with status, jobId, search and pagination'],
                  ['GET', <C>/applications/:id</C>, 'Application detail with its status history'],
                  ['POST', <C>/jobs/:jobId/apply</C>, 'Apply with a cover letter and optional document'],
                  ['POST', <C>/applications/:id/withdraw</C>, 'Withdraw an application'],
                  ['GET', <C>/saved-jobs</C>, 'List saved jobs'],
                  ['POST', <C>/saved-jobs/:jobId/toggle</C>, 'Save or unsave a job'],
                ]}
              />
              <H3>Employer</H3>
              <P>All employer routes require the employer role.</P>
              <DataTable
                head={['Method', 'Path', 'Description']}
                rows={[
                  ['GET / PUT', <C>/employer/company</C>, 'Read or update the company profile'],
                  ['GET', <C>/employer/dashboard</C>, 'Totals and recent applications'],
                  ['GET / POST', <C>/employer/jobs</C>, 'List or create jobs'],
                  ['GET / PATCH / DELETE', <C>/employer/jobs/:id</C>, 'Read, update, or delete a job'],
                  ['GET', <C>/employer/jobs/:jobId/applicants</C>, 'List applicants for a job'],
                  ['GET', <C>/employer/applications/:id</C>, 'Application detail with the candidate profile'],
                  ['PATCH', <C>/employer/applications/:id/status</C>, 'Change status with an optional note'],
                ]}
              />
              <H3>AI assistants</H3>
              <P>These routes require a candidate account and a configured LLM. They return 503 when no LLM key is set.</P>
              <DataTable
                head={['Method', 'Path', 'Description']}
                rows={[
                  ['POST', <C>/ai/jobs/:jobId/analyze</C>, 'Return a match score and analysis'],
                  ['POST', <C>/ai/jobs/:jobId/tailor-cv</C>, 'Produce a tailored CV and store it as a document'],
                  ['POST', <C>/ai/jobs/:jobId/cover-letter</C>, 'Draft a cover letter and store it as a document'],
                ]}
              />
              <H3>Discovery, interests and sync</H3>
              <DataTable
                head={['Method', 'Path', 'Auth', 'Description']}
                rows={[
                  ['GET / PUT', <C>/interests</C>, 'job_seeker', 'Read or update job search interests'],
                  ['GET', <C>/trackers</C>, 'job_seeker', 'List company trackers'],
                  ['POST', <C>/trackers/resolve</C>, 'job_seeker', 'Resolve a careers URL to an ATS board'],
                  ['POST / DELETE', <C>/trackers(/:id)</C>, 'job_seeker', 'Add or remove a company tracker'],
                  ['GET', <C>/external-jobs</C>, 'job_seeker', 'List cached external jobs'],
                  ['POST', <C>/external-jobs/search</C>, 'job_seeker', 'Run a market search'],
                  ['POST', <C>/external-jobs/refresh</C>, 'job_seeker', 'Refresh tracked companies'],
                  ['POST', <C>/external-jobs/rank</C>, 'premium', 'Rank external jobs against the profile'],
                  ['POST', <C>/sync/run</C>, 'X-Cron-Secret', 'Run the scheduled sync'],
                ]}
              />
              <H3>Billing</H3>
              <DataTable
                head={['Method', 'Path', 'Auth', 'Description']}
                rows={[
                  ['GET', <C>/billing/plans</C>, 'Public', 'List subscription plans'],
                  ['GET', <C>/billing/subscription</C>, 'job_seeker', 'Return the current subscription'],
                  ['POST', <C>/billing/checkout</C>, 'job_seeker', 'Start a Paystack checkout'],
                  ['POST', <C>/billing/verify</C>, 'job_seeker', 'Verify a Paystack reference'],
                  ['POST', <C>/billing/cancel</C>, 'job_seeker', 'Cancel and downgrade to Free'],
                  ['POST', <C>/billing/paystack/webhook</C>, 'Paystack signature', 'Receive Paystack events'],
                ]}
              />
            </Section>

            <Section id="security" title="Authentication & Security">
              <UL
                items={[
                  'Passwords are hashed with bcrypt (12 rounds by default). Plain-text passwords are never stored.',
                  'Sessions use JWT with HS256 and a seven-day default expiry, carrying the account role.',
                  'Every protected endpoint checks the role, and the interface blocks routes the account cannot use.',
                  'Logging out or changing the password revokes earlier tokens through a token_valid_after timestamp.',
                  'All database access uses parameterised queries.',
                  'Uploads are checked by extension, MIME type and magic bytes, with a 10 MB limit.',
                  'Google sign-in is available through Google Identity Services.',
                  'Password reset links are sent by email and expire after a fixed window.',
                  'Credentials and secret keys live in environment variables and are never committed.',
                ]}
              />
            </Section>

            <Section id="testing" title="Testing">
              <H3>Automated suite</H3>
              <P>
                The backend tests need neither a database nor an <C>.env</C> file; database access is mocked and the
                real Express app is started on an ephemeral port.
              </P>
              <Code>{TEST_COMMANDS}</Code>
              <H3>Smoke test the API</H3>
              <Code>{SMOKE_COMMANDS}</Code>
              <H3>What to check</H3>
              <UL
                items={[
                  'A cross-role request is rejected with 403.',
                  'An anonymous request to a protected route returns 401.',
                  'Register and login reject weak or mismatched input with 400.',
                  'Applying twice to the same job is refused.',
                  'Deleting a job with applications is refused.',
                ]}
              />
              <H3>Production smoke test</H3>
              <Code>{`curl -s https://activejobz-backend.onrender.com/api/health
curl -s "https://activejobz-backend.onrender.com/api/jobs?page=1&limit=5"`}</Code>
            </Section>

            <Section id="deployment" title="Deployment & Configuration">
              <H3>Services</H3>
              <DataTable
                head={['Service', 'Type', 'Purpose']}
                rows={[
                  ['activejobz', 'Static site', 'Serves the React app from frontend/dist'],
                  ['activejobz-backend', 'Web service', 'Runs the Express API and migrations'],
                  ['Managed MySQL', 'Database', 'Stores application data'],
                  ['Scheduled cron', 'Cron job', 'Triggers the daily job sync'],
                ]}
              />
              <H3>Build and start</H3>
              <UL
                items={[
                  <>Frontend build output: <C>frontend/dist</C>, served as a static site.</>,
                  <>Backend build: <C>npm run build</C>; start: <C>npm start</C>.</>,
                  <>The backend build step runs the migrations, so the schema is applied on deploy.</>,
                ]}
              />
              <H3>Scheduled sync</H3>
              <P>
                Trigger <C>POST /api/sync/run</C> daily with the header <C>X-Cron-Secret: &lt;CRON_SECRET&gt;</C> to refresh
                tracked company boards and market feeds.
              </P>
              <H3>Environment variables</H3>
              <DataTable
                head={['Variable', 'Required', 'Purpose']}
                rows={[
                  [<C>PORT</C>, 'No', 'API port; defaults to 5000'],
                  [<C>CLIENT_URL</C>, 'Yes', 'Frontend origin used for CORS and redirects'],
                  [<C>DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME</C>, 'Yes', 'MySQL connection'],
                  [<C>JWT_SECRET</C>, 'Yes', 'Token signing key, at least 32 characters'],
                  [<C>JWT_EXPIRES_IN</C>, 'No', 'Token lifetime; defaults to 7d'],
                  [<C>GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI</C>, 'No', 'Google sign-in'],
                  [<C>EMAIL_PROVIDER</C>, 'No', 'resend or smtp for transactional email'],
                  [<C>RESEND_API_KEY / SMTP_*</C>, 'No', 'Email delivery credentials'],
                  [<C>STORAGE_DRIVER</C>, 'No', 'local, supabase or r2'],
                  [<C>R2_* / SUPABASE_*</C>, 'No', 'Object storage credentials'],
                  [<C>LLM_PROVIDER / LLM_BASE_URL / LLM_API_KEY / LLM_MODEL</C>, 'No', 'AI assistants; without them the AI routes return 503'],
                  [<C>PAYSTACK_SECRET_KEY / PAYSTACK_WEBHOOK_SECRET</C>, 'No', 'Billing'],
                  [<C>TREG_TOKEN / TREG_BASE_URL</C>, 'No', 'AI job discovery'],
                  [<C>TREG_KILL_SWITCH</C>, 'No', 'Emergency stop for discovery calls'],
                  [<C>CRON_SECRET</C>, 'Yes', 'Protects the scheduled sync endpoint'],
                ]}
              />
              <Note>
                Secrets belong in the platform environment, not in the repository. Rotate any key that has been
                shared or committed.
              </Note>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
