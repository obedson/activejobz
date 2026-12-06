-- Reversible rollback for 003_credential_verification.sql
-- Run manually only if reverting migration 003. Drops only the columns added by 003.

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'certifications' AND column_name = 'verified_at') = 1,
  'ALTER TABLE certifications DROP COLUMN verified_at',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'certifications' AND column_name = 'verification_status') = 1,
  'ALTER TABLE certifications DROP COLUMN verification_status',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'certifications' AND column_name = 'credential_source') = 1,
  'ALTER TABLE certifications DROP COLUMN credential_source',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'job_seeker_profiles' AND column_name = 'learning_profile_url') = 1,
  'ALTER TABLE job_seeker_profiles DROP COLUMN learning_profile_url',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'job_seeker_profiles' AND column_name = 'learning_platform') = 1,
  'ALTER TABLE job_seeker_profiles DROP COLUMN learning_platform',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;