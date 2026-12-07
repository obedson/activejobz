-- Active Jobz: Google OAuth sign-in (MySQL 8, InnoDB, utf8mb4)
-- Strictly additive & idempotent.
-- password_hash becomes nullable so social-only accounts can exist; existing
-- rows keep their bcrypt hash. Guards use information_schema because
-- ADD COLUMN IF NOT EXISTS is only available from MySQL 8.0.29.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'auth_provider') = 0,
  'ALTER TABLE users ADD COLUMN auth_provider VARCHAR(20) NOT NULL DEFAULT ''local''',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'google_id') = 0,
  'ALTER TABLE users ADD COLUMN google_id VARCHAR(255) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'password_hash'
      AND is_nullable = 'NO') > 0,
  'ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl := IF(
  (SELECT COUNT(*) FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = 'users' AND index_name = 'uq_users_google_id') = 0,
  'ALTER TABLE users ADD UNIQUE KEY uq_users_google_id (google_id)',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;