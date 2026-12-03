SET @must_change_password_exists = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'employees'
    AND COLUMN_NAME = 'must_change_password'
);

SET @must_change_password_migration = IF(
  @must_change_password_exists = 0,
  'ALTER TABLE employees ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0',
  'SELECT 1'
);

PREPARE must_change_password_statement FROM @must_change_password_migration;
EXECUTE must_change_password_statement;
DEALLOCATE PREPARE must_change_password_statement;

ALTER TABLE employees
  MODIFY COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0;
