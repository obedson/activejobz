# Active Jobs Zone — Database Schema Design

MySQL 8, InnoDB, `utf8mb4` / `utf8mb4_unicode_ci`. Migrations are additive and idempotent in `db/migrations/*.sql`; reversible rollback scripts live in `db/rollbacks/`.

## Core Entity Relationships (`001_init.sql`)

```
users 1--1 job_seeker_profiles
users 1--1 employer_profiles
job_seeker_profiles 1--* education | experience | skills | certifications | referees
users 1--* documents
employer_profiles 1--* job_listings
job_listings 1--* applications
users 1--* applications          (seeker)
applications 1--* application_status_history
users *--* job_listings          (saved_jobs)
```

### Core Tables (`001_init.sql`)
- **`users`**: `id` PK, `email` UNIQUE, `password_hash`, `role` (`job_seeker` | `employer`), `first_name`, `last_name`, `phone`, `is_active`, timestamps.
- **`job_seeker_profiles`**: `user_id` PK FK -> `users.id`, `headline`, `summary`, `location`, `city`, `country`, `postal_code`, `linkedin_url`, `website_url`, `years_experience`, `current_title`, `primary_document_id` (nullable `BIGINT UNSIGNED`, application-managed reference to `documents.id`).
- **`employer_profiles`**: `user_id` PK FK -> `users.id`, `company_name`, `company_slug` UNIQUE NULL (auto-populated on registration & profile update), `industry`, `company_size`, `website`, `logo_url`, `description`, `location`, `is_published`, timestamps.
- **`education`**, **`experience`**, **`skills`**, **`certifications`**, **`referees`**: seeker CV sections FK -> `users.id`.
- **`documents`**: `id` PK, `user_id` FK -> `users.id`, `kind`, `file_name`, `file_path`, `file_size`, `mime_type`, `is_primary_cv`, `created_at`.
- **`job_listings`**: `id` PK, `employer_id` FK -> `employer_profiles.user_id`, `title`, `slug`, `description`, `requirements`, `responsibilities`, `employment_type`, `work_mode`, `location`, `city`, `country`, `salary_min`, `salary_max`, `salary_currency` (default `'NGN'`), `status` (`draft` | `published` | `closed` | `archived`), `published_at`, `expires_at`, timestamps.
- **`applications`**: `id` PK, `job_id` FK, `seeker_id` FK, `document_id` FK -> `documents.id` (`ON DELETE SET NULL`), `cover_letter`, `match_score`, `match_reasons` JSON, `status`, `UNIQUE (job_id, seeker_id)`.
- **`application_status_history`** and **`saved_jobs`**.

## AI Search, Billing & Security Tables (`002_ai_search_and_subscriptions.sql`)

- **`user_security_state`**: `user_id` PK FK -> `users.id`, `token_valid_after` DATETIME (used to revoke prior JWTs on logout or password change).
- **`subscription_plans`**: `slug` PK (`free`, `pro`, `premium`), `name`, `tagline`, `price_kobo`, `currency`, `paystack_plan_code`, `max_followed_companies`, `weekly_market_searches`, `daily_refresh_limit`, `features_json`, `is_active`.
- **`user_subscriptions`**: `id` PK, `user_id` UNIQUE FK -> `users.id`, `plan_slug` FK -> `subscription_plans.slug`, `status`, Paystack customer/subscription/email_token/reference fields, period timestamps.
- **`seeker_interests`**: `user_id` PK FK -> `users.id`, `target_roles` JSON, `skills` JSON, `preferred_locations` JSON, `work_modes` JSON, `salary_min`, `salary_max`, `salary_currency`, `onboarding_completed`.
- **`company_trackers`**: `id` PK, `user_id` FK -> `users.id`, `company_name`, `careers_url`, `ats_provider`, `board_token`, `domain`, `status`, `last_synced_at`, `last_error`, `UNIQUE (user_id, ats_provider, board_token)`.
- **`job_source_registry`**: `id` PK, `source_key` UNIQUE, `provider`, `tier_required` (`free` | `pro` | `premium`), `cost_per_call_micro`, `daily_call_cap`, `calls_today`, `calls_today_date`, `is_enabled`, `config_json`.
- **`external_jobs`**: `id` PK, `provider`, `external_id`, `company_name`, `title`, `location`, `work_mode`, `employment_type`, `salary_text`, `source_url`, `tier_required`, `tags_json`, `raw_summary` (truncated `<= 240` chars — full job descriptions are never republished), `posted_at`, `fetched_at`, `UNIQUE (provider, external_id)`.
- **`sync_runs`**: `id` PK, `trigger_type`, `triggered_by`, `tier_scope`, `sources_called`, `jobs_upserted`, `estimated_cost_micro`, `status`, `error_message`, `started_at`, `finished_at`.
- **`user_daily_usage`**: `id` PK, `user_id` FK, `usage_date`, `market_searches`, `tracker_refreshes`, `ai_rankings`, `estimated_cost_micro`, `UNIQUE (user_id, usage_date)`.
- **`search_cache`**: `cache_key` CHAR(64) PK (SHA-256), `provider`, `query_params_json`, `response_json`, `cost_micro`, `expires_at`, `created_at`.

Rollback: `db/rollbacks/002_ai_search_and_subscriptions.down.sql` drops only the `002` tables cleanly without touching `001` core records.
