# Active Jobs Zone — Wireframes and User Journeys

Low-fidelity layouts for the capstone. Not pixel designs: they fix the information hierarchy,
the navigation model and the states each screen must handle.

## Navigation model

```
Public (no session)
  Home /            - hero, role selection, featured jobs, featured companies
  Jobs /jobs        - search + filters + results
  Job detail /jobs/:id
  Company /companies/:slug
  Login /login
  Register /register  (role cards: Job seeker | Employer)

Job seeker (role guard)
  Dashboard /dashboard        - profile completeness, active applications, saved jobs
  AI Job Search /discover     - external jobs feed, company ATS trackers, seeker interests
  Plans & Billing /billing    - Free / Pro / Premium tiers with Paystack checkout
  Profile /profile            - personal info + CV sections + password security
  Documents /documents        - vault
  Applications /applications  - status tracking
  Saved jobs /saved-jobs

Employer (role guard)
  Dashboard /employer         - jobs, applicant counts, recent applicants
  Company profile /employer/company
  Jobs /employer/jobs
  Job editor /employer/jobs/new | /employer/jobs/:id/edit
  Applicants /employer/jobs/:id/applicants
  Applicant /employer/applications/:id
```

Every data screen handles: loading, empty, error and success-feedback states.

## Primary user journeys

### J1 - Job seeker applies to a job
1. Land on `/`, browse featured jobs or go to `/jobs`.
2. Search "React" and filter by Remote.
3. Open a job, read the description and requirements.
4. Click **Apply**. If not logged in, redirect to `/login` with a return URL.
5. Choose primary CV and write a cover letter (or generate one with AI).
6. Submit. Confirmation state + the application appears in `/applications`.
7. Status changes as the employer acts; seeker sees history in the application detail.

### J2 - Employer hires through the pipeline
1. Register as employer, create the company profile.
2. Create a job listing, save as draft, then publish.
3. Open the job's **Applicants** screen.
4. Open an applicant: profile, CV, documents, cover letter, match analysis.
5. Move status `submitted -> under_review -> shortlisted -> hired` with a note each time.
6. History is visible to the seeker.

### J3 - Job seeker builds a CV once and reuses it
1. Complete personal info, education, experience, skills, certifications, referees.
2. Upload a PDF CV and mark it primary.
3. Dashboard shows profile completeness.
4. Apply to several jobs without re-entering data.

## Wireframes

### Home (public)
```
+---------------------------------------------------------------+
| Active Jobs Zone                              Login  Register|
+---------------------------------------------------------------+
|  Find work that fits your profile                             |
|  [ Search jobs ]  [ Browse as job seeker ] [ Post a job ]     |
+---------------------------------------------------------------+
|  Featured jobs                                   See all >   |
|  +----------------------------+  +----------------------------+|
|  | Senior React Developer     |  | Product Designer           ||
|  | Acme Ltd - Remote          |  | Globex - Hybrid           ||
|  | NGN 300k-500k  Full time   |  | NGN 250k-400k  Full time  ||
|  +----------------------------+  +----------------------------+|
+---------------------------------------------------------------+
|  For employers                                                |
|  Post a vacancy, review applicants, track your pipeline.      |
+---------------------------------------------------------------+
```

### Jobs search
```
+---------------------------------------------------------------+
| Jobs                                                          |
| [ keyword............ ] [Location v] [Type v] [Mode v] [Search]|
+---------------------------------------------------------------+
| 6 results for "react"                                         |
| +-------------------------------------------------------------+|
| | Senior React Developer                          Save  Apply  ||
| | Acme Ltd · Remote · Full time · NGN 300k-500k              ||
| | 3 yrs · React, TypeScript, Node                             ||
| +-------------------------------------------------------------+|
| ...                                                           |
+---------------------------------------------------------------+
|                                             < 1 2 3 >        |
```

### Job detail
```
+---------------------------------------------------------------+
| < Back to jobs                                                |
| Senior React Developer                                        |
| Acme Ltd · Remote · Full time                                 |
| NGN 300k - 500k · Posted 3 days ago                           |
| [ Save ]                        [ Apply now ]                 |
+---------------------------------------------------------------+
| About the role                                                |
| ...                                                           |
| Requirements                                                  |
| ...                                                           |
+---------------------------------------------------------------+
| About Acme Ltd                                                |
| ...                                    View company profile > |
+---------------------------------------------------------------+
```

### Apply modal
```
+---------------------------------------------------------------+
| Apply: Senior React Developer                            [x]  |
+---------------------------------------------------------------+
| CV *                                                          |
| [ modern_cv.pdf  (primary)              ]  [ Upload new ]      |
| Cover letter                                                  |
| [ Generate with AI ]                                          |
| +-----------------------------------------------------------+ |
| | Tell us why you are a good fit...                         | |
| +-----------------------------------------------------------+ |
|                         [ Cancel ]  [ Submit application ]    |
+---------------------------------------------------------------+
```

### Seeker dashboard
```
+---------------------------------------------------------------+
| Welcome back, Ada                          Profile 60% complete|
+---------------------------------------------------------------+
| +------------------+ +------------------+ +------------------+|
| | Active apps   5  | | Interviews    1  | | Saved jobs    8  ||
| +------------------+ +------------------+ +------------------+|
+---------------------------------------------------------------+
| Recent applications                        View all >         |
| Senior React Developer   Acme Ltd      Under review           |
| Product Designer         Globex        Submitted              |
+---------------------------------------------------------------+
| Saved jobs                                 View all >         |
+---------------------------------------------------------------+
```

### Seeker profile (CV sections)
```
+---------------------------------------------------------------+
| Profile                                          Save         |
+---------------------------------------------------------------+
| [Personal] [Education] [Experience] [Skills] [Certs] [Referees]|
+---------------------------------------------------------------+
| Personal information                                          |
| First name [Ada]   Last name [Okoro]                          |
| Email [ada@example.com]  Phone [+234...]                      |
| Location [Lagos]  City [Lagos]  Country [Nigeria]             |
| Headline [Senior Frontend Engineer]                           |
| Summary [..]                                                  |
+---------------------------------------------------------------+
```

### Documents vault
```
+---------------------------------------------------------------+
| Documents                                     [ Upload ]      |
+---------------------------------------------------------------+
| file                kind        size     uploaded     actions  |
| modern_cv.pdf       CV          148 KB   2 days ago   download  |
| cover_acme.docx     Cover letter 96 KB  2 days ago   download  |
| portfolio.pdf       Portfolio   1.2 MB   1 week ago   download  |
+---------------------------------------------------------------+
| Drop zone: PDF, DOC, DOCX, PNG, JPG up to 10 MB                |
+---------------------------------------------------------------+
```

### Employer dashboard
```
+---------------------------------------------------------------+
| Acme Ltd                                      [ + Post a job ]|
+---------------------------------------------------------------+
| +------------------+ +------------------+ +------------------+|
| | Open jobs     3  | | Applicants    12 | | Shortlisted   4  ||
| +------------------+ +------------------+ +------------------+|
+---------------------------------------------------------------+
| Recent applicants                                             |
| Ada Okoro      Senior React Developer   Shortlisted           |
| John Deo       Senior React Developer   Under review           |
+---------------------------------------------------------------+
```

### Employer job editor
```
+---------------------------------------------------------------+
| New job listing                                               |
| Title [Senior React Developer]                                |
| Employment type [Full time v]   Work mode [Remote v]           |
| Location [Lagos]  City [Lagos]  Country [Nigeria]             |
| Salary min [300000]  max [500000]  currency [NGN v]           |
| Description [..]                                              |
| Requirements [..]                                             |
| Responsibilities [..]                                         |
| Status [ Draft v ]                                            |
|              [ Save draft ]  [ Publish ]                      |
+---------------------------------------------------------------+
```

### Employer applicants
```
+---------------------------------------------------------------+
| Applicants - Senior React Developer                           |
| [All v] [Search applicant...]                                 |
+---------------------------------------------------------------+
| Name            Match   Status          Applied      Action    |
| Ada Okoro       87%     Shortlisted     2 days ago   View      |
| John Deo        64%     Under review    3 days ago   View      |
+---------------------------------------------------------------+
```

### Employer applicant detail
```
+---------------------------------------------------------------+
| < Back to applicants                                          |
| Ada Okoro - Senior React Developer                            |
| Status: [ Shortlisted v ]   [ Update status ]                 |
+---------------------------------------------------------------+
| [Profile] [CV] [Documents] [Cover letter] [AI match]          |
+---------------------------------------------------------------+
| Match analysis                                                |
| Score 87%                                                     |
| Skills: React, TypeScript, Node                               |
| Experience: 5 yrs (target 3+)                                 |
| Location: Lagos (matches)                                     |
+---------------------------------------------------------------+
| Status history                                                |
| 2 days ago  submitted      received                            |
| 1 day ago   under_review   portfolio looks strong             |
| 6 hours ago shortlisted    invite to interview                 |
+---------------------------------------------------------------+
```

### Login / Register
```
+---------------------------------------------------------------+
| ActiveJobz                                                       |
| [ Login | Register ]                                          |
+---------------------------------------------------------------+
| Email    [                ]                                   |
| Password [                ]                                   |
|                          [ Login ]                            |
| Forgot password?                                            |
+---------------------------------------------------------------+
| Register:  ( ) Job seeker   ( ) Employer                       |
| First name [ ]  Last name [ ]                                 |
| Email [ ]  Phone [ ]  Password [ ]  Confirm [ ]                |
|                          [ Create account ]                   |
+---------------------------------------------------------------+
```

## States to implement everywhere

- **Loading**: skeleton or spinner while fetching.
- **Empty**: clear message plus a call to action (e.g. "No applications yet - find a job").
- **Error**: readable message with a retry action; never a blank screen.
- **Success**: toast or inline confirmation for create/update/delete/apply/status change.
- **Validation**: inline field errors on forms, and a server error summary when the API rejects.
- **Unauthorized**: redirect to login for protected routes; hide nav entries for other roles.