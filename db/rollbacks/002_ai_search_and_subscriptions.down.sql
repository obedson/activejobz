-- Reversible rollback for 002_ai_search_and_subscriptions.sql
-- Run manually only if reverting migration 002. Does not touch core 001 tables.

DROP TABLE IF EXISTS search_cache;
DROP TABLE IF EXISTS user_daily_usage;
DROP TABLE IF EXISTS sync_runs;
DROP TABLE IF EXISTS external_jobs;
DROP TABLE IF EXISTS job_source_registry;
DROP TABLE IF EXISTS company_trackers;
DROP TABLE IF EXISTS seeker_interests;
DROP TABLE IF EXISTS user_subscriptions;
DROP TABLE IF EXISTS subscription_plans;
DROP TABLE IF EXISTS user_security_state;
