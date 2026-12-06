-- Active Jobz: learning-profile links and credential verification tracking (MySQL 8, InnoDB, utf8mb4)
-- Strictly additive & idempotent.
-- Guards use information_schema because ADD COLUMN IF NOT EXISTS is only available
-- from MySQL 8.0.29; this must run on every MySQL 8 release Render provides.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'job_seeker_profiles' AND column_name = 'learning_platform') = 0,
  'ALTER TABLE job_seeker_profiles ADD COLUMN learning_platform VARCHAR(50) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'job_seeker_profiles' AND column_name = 'learning_profile_url') = 0,
  'ALTER TABLE job_seeker_profiles ADD COLUMN learning_profile_url VARCHAR(500) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'certifications' AND column_name = 'credential_source') = 0,
  'ALTER TABLE certifications ADD COLUMN credential_source VARCHAR(30) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'certifications' AND column_name = 'verification_status') = 0,
  'ALTER TABLE certifications ADD COLUMN verification_status VARCHAR(20) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'certifications' AND column_name = 'verified_at') = 0,
  'ALTER TABLE certifications ADD COLUMN verified_at DATETIME NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;