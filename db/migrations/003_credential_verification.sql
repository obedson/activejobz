-- Active Jobz: learning-profile links and credential verification tracking (MySQL 8, InnoDB, utf8mb4)
-- Strictly additive & idempotent.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

ALTER TABLE job_seeker_profiles
  ADD COLUMN IF NOT EXISTS learning_platform VARCHAR(50) NULL,
  ADD COLUMN IF NOT EXISTS learning_profile_url VARCHAR(500) NULL;

ALTER TABLE certifications
  ADD COLUMN IF NOT EXISTS credential_source VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NULL,
  ADD COLUMN IF NOT EXISTS verified_at DATETIME NULL;
