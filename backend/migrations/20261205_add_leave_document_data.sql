SET @leave_document_data_exists = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'employee_leave'
    AND COLUMN_NAME = 'task_document_data'
);

SET @leave_document_data_migration = IF(
  @leave_document_data_exists = 0,
  'ALTER TABLE employee_leave ADD COLUMN task_document_data MEDIUMTEXT NULL',
  'SELECT 1'
);

PREPARE leave_document_data_statement FROM @leave_document_data_migration;
EXECUTE leave_document_data_statement;
DEALLOCATE PREPARE leave_document_data_statement;
