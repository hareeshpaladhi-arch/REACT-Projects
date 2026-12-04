SET @profile_image_exists = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'employees'
    AND COLUMN_NAME = 'profile_image'
);

SET @profile_image_migration = IF(
  @profile_image_exists = 0,
  'ALTER TABLE employees ADD COLUMN profile_image MEDIUMTEXT NULL',
  'SELECT 1'
);

PREPARE profile_image_statement FROM @profile_image_migration;
EXECUTE profile_image_statement;
DEALLOCATE PREPARE profile_image_statement;
