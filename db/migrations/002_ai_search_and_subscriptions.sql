-- Active Jobs Zone: Tiered AI Job Search, Subscriptions, Cost Guardrails & Security State (MySQL 8, InnoDB, utf8mb4)
-- Strictly additive & idempotent.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS user_security_state (
  user_id BIGINT UNSIGNED NOT NULL,
  token_valid_after DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_security_state_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscription_plans (
  slug VARCHAR(30) NOT NULL,
  name VARCHAR(100) NOT NULL,
  tagline VARCHAR(200) NOT NULL,
  price_kobo INT UNSIGNED NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL DEFAULT 'NGN',
  paystack_plan_code VARCHAR(100) NULL,
  max_followed_companies INT UNSIGNED NULL,
  weekly_market_searches INT UNSIGNED NULL,
  daily_refresh_limit INT UNSIGNED NOT NULL DEFAULT 1,
  features_json JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO subscription_plans
  (slug, name, tagline, price_kobo, currency, max_followed_companies, weekly_market_searches, daily_refresh_limit, features_json, is_active)
VALUES
  (
    'free',
    'Company Tracker',
    'Track up to 10 company career boards with daily refresh and 5 weekly teaser searches.',
    0,
    'NGN',
    10,
    5,
    1,
    JSON_ARRAY(
      'Follow up to 10 companies on supported ATS boards',
      'Daily automatic refresh of free company boards',
      '5 market-wide teaser searches per week',
      'Core CV profile, applications & LongCat AI match tools'
    ),
    1
  ),
  (
    'pro',
    'Market Search',
    'Unlimited company tracking, saved interest profiles & daily flat-rate market board search.',
    500000,
    'NGN',
    NULL,
    NULL,
    1,
    JSON_ARRAY(
      'Unlimited company board trackers',
      'Daily market-wide search (RemoteOK, Indeed, WeWorkRemotely, HN Hiring)',
      'Saved search & interest matching alerts',
      'All Free features included'
    ),
    1
  ),
  (
    'premium',
    'Priority',
    'Global LinkedIn & broad company index search, 2x daily refresh, AI ranking & profile boost.',
    1500000,
    'NGN',
    NULL,
    NULL,
    2,
    JSON_ARRAY(
      'Everything in Pro plus LinkedIn global & broad company search',
      '2x daily automatic refresh',
      'AI match ranking across external listings',
      'Profile boost & priority support'
    ),
    1
  );

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  plan_slug VARCHAR(30) NOT NULL DEFAULT 'free',
  status ENUM('active','past_due','cancelled','non_renewing') NOT NULL DEFAULT 'active',
  paystack_customer_code VARCHAR(100) NULL,
  paystack_subscription_code VARCHAR(100) NULL,
  paystack_email_token VARCHAR(100) NULL,
  last_reference VARCHAR(120) NULL,
  current_period_start DATETIME NULL,
  current_period_end DATETIME NULL,
  cancelled_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_subscription_user (user_id),
  KEY idx_user_sub_plan (plan_slug),
  KEY idx_user_sub_ref (last_reference),
  CONSTRAINT fk_user_sub_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_user_sub_plan FOREIGN KEY (plan_slug) REFERENCES subscription_plans (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seeker_interests (
  user_id BIGINT UNSIGNED NOT NULL,
  target_roles JSON NOT NULL,
  skills JSON NOT NULL,
  preferred_locations JSON NOT NULL,
  work_modes JSON NOT NULL,
  salary_min INT UNSIGNED NULL,
  salary_max INT UNSIGNED NULL,
  salary_currency CHAR(3) NOT NULL DEFAULT 'NGN',
  onboarding_completed TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_seeker_interests_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS company_trackers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  company_name VARCHAR(200) NOT NULL,
  careers_url VARCHAR(500) NOT NULL,
  ats_provider VARCHAR(50) NOT NULL,
  board_token VARCHAR(200) NOT NULL,
  domain VARCHAR(255) NULL,
  status ENUM('active','unsupported','paused') NOT NULL DEFAULT 'active',
  last_synced_at DATETIME NULL,
  last_error VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tracker_user_ats_board (user_id, ats_provider, board_token),
  KEY idx_trackers_user (user_id),
  KEY idx_trackers_status (status),
  CONSTRAINT fk_trackers_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS job_source_registry (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source_key VARCHAR(100) NOT NULL,
  provider VARCHAR(50) NOT NULL,
  tier_required ENUM('free','pro','premium') NOT NULL DEFAULT 'free',
  cost_per_call_micro INT UNSIGNED NOT NULL DEFAULT 0,
  daily_call_cap INT UNSIGNED NOT NULL DEFAULT 100,
  calls_today INT UNSIGNED NOT NULL DEFAULT 0,
  calls_today_date DATE NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  config_json JSON NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_source_registry_key (source_key),
  KEY idx_source_tier (tier_required, is_enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO job_source_registry
  (source_key, provider, tier_required, cost_per_call_micro, daily_call_cap, is_enabled, config_json)
VALUES
  ('greenhouse.companies.jobs', 'greenhouse', 'free', 0, 500, 1, JSON_OBJECT('mode', 'company_board')),
  ('ashby.companies.jobs', 'ashby', 'free', 0, 500, 1, JSON_OBJECT('mode', 'company_board')),
  ('smartrecruiters.company.postings', 'smartrecruiters', 'free', 0, 500, 1, JSON_OBJECT('mode', 'company_board')),
  ('lever.postings.list', 'lever', 'free', 0, 500, 1, JSON_OBJECT('mode', 'company_board')),
  ('lever.eu.postings.list', 'lever_eu', 'free', 0, 500, 1, JSON_OBJECT('mode', 'company_board')),
  ('workable.account.jobs', 'workable', 'free', 0, 500, 1, JSON_OBJECT('mode', 'company_board')),
  ('treg.companies.jobs', 'treg_routed_board', 'free', 0, 200, 1, JSON_OBJECT('mode', 'company_board_routed')),
  ('crawl4ai.remoteok.search.jobs', 'crawl4ai_remoteok', 'pro', 150, 100, 1, JSON_OBJECT('mode', 'market_search')),
  ('crawl4ai.indeed.search.jobs', 'crawl4ai_indeed', 'pro', 150, 100, 1, JSON_OBJECT('mode', 'market_search')),
  ('crawl4ai.weworkremotely.search.jobs', 'crawl4ai_weworkremotely', 'pro', 150, 100, 1, JSON_OBJECT('mode', 'market_search')),
  ('crawl4ai.hackernews.jobs.hiring', 'crawl4ai_hn', 'pro', 150, 60, 1, JSON_OBJECT('mode', 'market_search')),
  ('anyapi.linkedin.search.jobs', 'anyapi_linkedin', 'premium', 500, 50, 1, JSON_OBJECT('mode', 'market_search_premium')),
  ('treg.companies.jobs.search', 'treg_broad_search', 'premium', 1000, 30, 1, JSON_OBJECT('mode', 'market_search_premium', 'max_cost_usd', '0.02'));

CREATE TABLE IF NOT EXISTS external_jobs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  provider VARCHAR(60) NOT NULL,
  external_id VARCHAR(255) NOT NULL,
  company_name VARCHAR(200) NOT NULL,
  company_domain VARCHAR(255) NULL,
  title VARCHAR(255) NOT NULL,
  location VARCHAR(200) NULL,
  work_mode ENUM('remote','hybrid','onsite','unknown') NOT NULL DEFAULT 'unknown',
  employment_type VARCHAR(50) NULL,
  salary_text VARCHAR(200) NULL,
  source_url VARCHAR(1000) NOT NULL,
  tier_required ENUM('free','pro','premium') NOT NULL DEFAULT 'free',
  tags_json JSON NULL,
  raw_summary VARCHAR(500) NULL,
  posted_at DATETIME NULL,
  fetched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ext_provider_id (provider, external_id),
  KEY idx_ext_tier_fetched (tier_required, fetched_at),
  KEY idx_ext_company (company_name),
  KEY idx_ext_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  trigger_type ENUM('cron','manual','on_demand') NOT NULL,
  triggered_by BIGINT UNSIGNED NULL,
  tier_scope VARCHAR(30) NOT NULL DEFAULT 'all',
  sources_called INT UNSIGNED NOT NULL DEFAULT 0,
  jobs_upserted INT UNSIGNED NOT NULL DEFAULT 0,
  estimated_cost_micro BIGINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('running','completed','failed','skipped_kill_switch') NOT NULL DEFAULT 'running',
  error_message TEXT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_sync_runs_started (started_at),
  CONSTRAINT fk_sync_runs_user FOREIGN KEY (triggered_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_daily_usage (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  usage_date DATE NOT NULL,
  market_searches INT UNSIGNED NOT NULL DEFAULT 0,
  tracker_refreshes INT UNSIGNED NOT NULL DEFAULT 0,
  ai_rankings INT UNSIGNED NOT NULL DEFAULT 0,
  estimated_cost_micro BIGINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_usage_date (user_id, usage_date),
  CONSTRAINT fk_user_usage_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS search_cache (
  cache_key CHAR(64) NOT NULL,
  provider VARCHAR(60) NOT NULL,
  query_params_json JSON NOT NULL,
  response_json MEDIUMTEXT NOT NULL,
  cost_micro INT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (cache_key),
  KEY idx_search_cache_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
