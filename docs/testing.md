# Testing the Active Jobz API

This guide covers two ways to verify the backend: the automated Vitest suite (no
database needed) and manual smoke tests against a running server with `curl`.

- Local API base: `http://localhost:5000/api`
- Production API base: `https://activejobz-backend.onrender.com/api`

## 1. Prerequisites

- Node.js 20+ (24 recommended) and npm
- `curl` and `jq` (optional, but makes token handling much easier)
- MySQL 8 — **only** required to run the backend server locally. The automated
  test suite mocks the database layer and needs no MySQL.
- Any REST client (Postman, Insomnia, HTTPie) if you prefer a GUI.

## 2. Automated test suite (no database required)

```bash
cd backend
npm ci
npm test
```

`npm test` runs `vitest run`: 15 test files / 112 tests covering auth, AI,
documents, storage (R2 / Supabase / local), jobs, applications, pagination and
the Express integration surface. Database access is mocked with `vi.mock`, and
the real Express app is booted on an ephemeral port (`app.listen(0)`).

Also worth running:

```bash
npm run typecheck                              # tsc --noEmit
npm run build                                  # tsc -p tsconfig.json -> dist/
npx vitest run tests/routes.integration.test.ts   # a single file
```

## 3. Run the backend locally

```bash
cd backend
cp .env.example .env          # Windows: Copy-Item .env.example .env
# create the MySQL schema `activejobz`, then:
npm ci
npm run migrate               # apply db/migrations/*.sql
npm run seed                  # demo accounts + sample jobs
npm run dev                   # tsx watch src/server.ts
```

Health check:

```bash
curl -s http://localhost:5000/api/health
# {"status":"ok","time":"..."}
```

Seeded demo accounts (password `Demo@1234`):

| Role | Email |
| --- | --- |
| Job seeker | `seeker1@example.com` … `seeker4@example.com` |
| Employer | `employer1@example.com`, `employer2@example.com` |

## 4. Smoke test with curl

```bash
BASE=http://localhost:5000/api

# Health
curl -s $BASE/health

# Public job search — no auth required
curl -s "$BASE/jobs?page=1&limit=5"

# Register a job seeker
curl -s -X POST $BASE/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"tester@example.com","password":"Password123","role":"job_seeker","firstName":"Test","lastName":"User"}'

# Log in and capture the JWT
TOKEN=$(curl -s -X POST $BASE/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"tester@example.com","password":"Password123"}' | jq -r .token)
echo "$TOKEN"

# Who am I
curl -s $BASE/auth/me -H "Authorization: Bearer $TOKEN"

# Profile
curl -s $BASE/profile -H "Authorization: Bearer $TOKEN"
curl -s -X PUT $BASE/profile/personal \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"headline":"Backend Engineer"}'

# Document vault
curl -s $BASE/documents -H "Authorization: Bearer $TOKEN"

# Apply to a published job (the primary CV is used when documentId is omitted)
curl -s -X POST $BASE/jobs/1/apply \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"coverLetter":"I would be a strong fit for this role."}'
```

## 5. Employer flow

```bash
EMP=$(curl -s -X POST $BASE/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"employer1@example.com","password":"Demo@1234"}' | jq -r .token)

# Company profile
curl -s -X PUT $BASE/employer/company \
  -H "Authorization: Bearer $EMP" -H "Content-Type: application/json" \
  -d '{"companyName":"Acme Ltd","industry":"Software","location":"Lagos"}'

# Create a job
curl -s -X POST $BASE/employer/jobs \
  -H "Authorization: Bearer $EMP" -H "Content-Type: application/json" \
  -d '{"title":"Backend Engineer","description":"Design and build our public API.","employmentType":"full_time","workMode":"remote","city":"Lagos","country":"Nigeria","salaryMin":200000,"salaryMax":400000}'

# Dashboard (counts, recent jobs and applications)
curl -s $BASE/employer/dashboard -H "Authorization: Bearer $EMP"
```

## 6. Authorization negative checks

Roles are enforced per route. Verify the guards reject cross-role and anonymous access:

```bash
# Employer token on a job-seeker route -> 403
curl -s -o /dev/null -w "%{http_code}\n" $BASE/profile -H "Authorization: Bearer $EMP"

# No token -> 401
curl -s -o /dev/null -w "%{http_code}\n" $BASE/profile
```

## 7. Postman / REST client (optional)

A Postman collection may exist locally at `tests/activejobz.postman_collection.json`.
That path is gitignored, so it is not present in a fresh clone. If you have a copy:
set the `baseUrl` variable to your API base, then run the Login requests to populate
`seekerToken` and `employerToken`. The `curl` examples above are self-sufficient and
do not depend on the collection.

## 8. Production smoke test

```bash
curl -s https://activejobz-backend.onrender.com/api/health
curl -s "https://activejobz-backend.onrender.com/api/jobs?page=1&limit=5"
```

Both should return JSON. A `401`/`403` on an authenticated route still confirms the
server is up and the guards are working; only `GET /api/health` and `GET /api/jobs`
are public.

## 9. Troubleshooting

- `npm test` fails on a fresh clone — run `npm ci` first; the tests need no `.env`
  and no MySQL.
- `ECONNREFUSED` on `localhost:5000` — the server is not running, or `PORT` in `.env`
  is set to something else.
- `400` on register/login — check the field constraints: `password` must be at least
  8 characters and `role` must be `job_seeker` or `employer`.
- `400 This job is not open for applications` — the job is a draft or expired; use a
  seeded job or publish one through the employer API first.
