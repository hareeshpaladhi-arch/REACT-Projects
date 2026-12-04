CREATE TABLE IF NOT EXISTS employee_sessions (
  session_id CHAR(36) NOT NULL,
  employee_id VARCHAR(255) NOT NULL,
  user_agent VARCHAR(512) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  PRIMARY KEY (session_id),
  KEY idx_employee_sessions_active (employee_id, revoked_at, expires_at),
  KEY idx_employee_sessions_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
