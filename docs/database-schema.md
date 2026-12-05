# ActiveJobz - Database Schema Design

MySQL 8, InnoDB, utf8mb4 / utf8mb4_unicode_ci. All tables use an auto-increment `id` unless a
natural key is clearer. Foreign keys are enforced with `ON DELETE CASCADE` where a child cannot
exist without its parent.

## Entity relationship summary

```
users 1--1 job_seeker_profiles
users 1--1 employer_profiles
job_seeker_profiles 1--* education
job_seeker_profiles 1--* experience
job_seeker_profiles 1--* skills
job_seeker_profiles 1--* certifications
job_seeker_profiles 1--* referees
users 1--* documents
employer_profiles 1--* job_listings
job_listings 1--* applications
users 1--* applications          (seeker)
applications 1--* application_status_history
users *--* job_listings          (saved_jobs)
```

## Tables

### users
| Column | Type | Notes |
| --- | --- | --- |
| id | bigint PK AI | |
| email | varchar(255) UNIQUE NOT NULL | login identifier |
| password_hash | varchar(255) NOT NULL | bcrypt |
| role | enum('job_seeker','employer') NOT NULL | |
| first_name | varchar(100) NOT NULL | |
| last_name | varchar(100) NOT NULL | |
| phone | varchar(32) NULL | |
| is_active | tinyint(1) DEFAULT 1 | |
| created_at | datetime DEFAULT CURRENT_TIMESTAMP | |
| updated_at | datetime ON UPDATE CURRENT_TIMESTAMP | |

Indexes: `email` (unique), `role`.

### job_seeker_profiles
| Column | Type | Notes |
| --- | --- | --- |
| user_id | bigint PK FK -> users.id | one profile per seeker |
| headline | varchar(200) NULL | |
| summary | text NULL | |
| location | varchar(200) NULL | |
| city | varchar(100) NULL | |
| country | varchar(100) NULL | |
| postal_code | varchar(20) NULL | |
| linkedin_url | varchar(500) NULL | |
| website_url | varchar(500) NULL | |
| years_experience | tinyint UNSIGNED NULL | |
| current_title | varchar(200) NULL | |
| primary_document_id | bigint NULL FK -> documents.id | primary CV |
| created_at / updated_at | datetime | |

### employer_profiles
| Column | Type | Notes |
| --- | --- | --- |
| user_id | bigint PK FK -> users.id | |
| company_name | varchar(200) NULL | completed from the company profile; the API blocks posting jobs until it is set |
| company_slug | varchar(220) UNIQUE NOT NULL | URL key |
| industry | varchar(100) NULL | |
| company_size | varchar(50) NULL | |
| website | varchar(500) NULL | |
| logo_url | varchar(500) NULL | |
| description | text NULL | |
| location | varchar(200) NULL | |
| is_published | tinyint(1) DEFAULT 0 | |
| created_at / updated_at | datetime | |

### education
`id`, `user_id` FK, `institution`, `degree`, `field_of_study`, `start_date` date,
`end_date` date, `currently_enrolled` tinyint(1), `gpa` varchar(20), `description` text,
`sort_order` int, `created_at`.

### experience
`id`, `user_id` FK, `title`, `company`, `location`, `start_date`, `end_date`,
`currently_employed` tinyint(1), `achievements` text (JSON array), `description` text,
`sort_order` int, `created_at`.

### skills
`id`, `user_id` FK, `name`, `level` enum('beginner','intermediate','advanced','expert'),
`category`, `years_experience` tinyint, `context` varchar(500), `created_at`.

### certifications
`id`, `user_id` FK, `name`, `issuing_organization`, `issue_date`, `expiration_date`,
`credential_id`, `credential_url`, `created_at`.

### referees
`id`, `user_id` FK, `name`, `title`, `company`, `email`, `phone`, `relationship`, `created_at`.

### documents
| Column | Type | Notes |
| --- | --- | --- |
| id | bigint PK AI | |
| user_id | bigint FK -> users.id | owner |
| kind | enum('cv','cover_letter','portfolio','other') NOT NULL | |
| file_name | varchar(255) NOT NULL | original name |
| file_path | varchar(500) NOT NULL | storage key |
| file_size | int UNSIGNED NOT NULL | bytes |
| mime_type | varchar(100) NOT NULL | |
| is_primary_cv | tinyint(1) DEFAULT 0 | |
| created_at | datetime | |

Indexes: `(user_id, kind)`, `is_primary_cv`.

### job_listings
| Column | Type | Notes |
| --- | --- | --- |
| id | bigint PK AI | |
| employer_id | bigint FK -> employer_profiles.user_id | |
| title | varchar(255) NOT NULL | |
| slug | varchar(280) NULL | optional public key |
| description | text NOT NULL | |
| requirements | text NULL | |
| responsibilities | text NULL | |
| employment_type | enum('full_time','part_time','contract','internship','temporary') | |
| work_mode | enum('remote','hybrid','onsite') | |
| location | varchar(200) NULL | |
| city | varchar(100) NULL | |
| country | varchar(100) NULL | |
| salary_min | int UNSIGNED NULL | |
| salary_max | int UNSIGNED NULL | |
| salary_currency | char(3) DEFAULT 'NGN' | |
| status | enum('draft','published','closed','archived') DEFAULT 'draft' | |
| published_at | datetime NULL | |
| expires_at | datetime NULL | |
| created_at / updated_at | datetime | |

Indexes: `status`, `employer_id`, `location`, `employment_type`, `work_mode`. Keyword search uses indexed `LIKE` matching on `title`, `description` and `company_name`.

### applications
| Column | Type | Notes |
| --- | --- | --- |
| id | bigint PK AI | |
| job_id | bigint FK -> job_listings.id | |
| seeker_id | bigint FK -> users.id | |
| document_id | bigint FK -> documents.id NULL | CV used |
| cover_letter | text NULL | |
| match_score | decimal(4,3) NULL | 0.000 - 1.000 |
| match_reasons | json NULL | |
| status | enum('submitted','under_review','shortlisted','rejected','hired') DEFAULT 'submitted' | |
| applied_at | datetime DEFAULT CURRENT_TIMESTAMP | |
| updated_at | datetime | |

Constraints: `UNIQUE (job_id, seeker_id)` prevents duplicates.
Indexes: `seeker_id`, `status`, `job_id`.

### application_status_history
`id`, `application_id` FK, `status` varchar(30) NOT NULL, `note` text NULL,
`changed_by` bigint FK -> users.id NULL, `created_at`.

### saved_jobs
`id`, `user_id` FK, `job_id` FK, `created_at`, `UNIQUE (user_id, job_id)`.

## Data integrity rules

- Deleting a user removes their profiles, CV sections, documents metadata, applications and
  saved jobs (cascade).
- A job listing cannot be deleted while applications exist; it is closed or archived instead.
- Only one document per user may have `is_primary_cv = 1` (enforced in the service layer).
- Application status changes are always written to `application_status_history`.
- Keyword search uses `LIKE` matching on title, description and company name; filters use indexed columns.

## Seed data plan

- Two demo employers with published companies and 6-8 published jobs.
- Four demo job seekers with complete profiles and documents.
- A handful of applications in different statuses so the employer pipeline is visible.
- Credentials documented in `docs/api-endpoints.md` and the README (demo only).