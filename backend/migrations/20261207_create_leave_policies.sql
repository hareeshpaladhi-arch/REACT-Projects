CREATE TABLE IF NOT EXISTS leave_policies (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  leave_type VARCHAR(50) NOT NULL,
  annual_allowance DECIMAL(5,2) NOT NULL DEFAULT 0,
  monthly_accrual DECIMAL(5,2) NOT NULL DEFAULT 0,
  carry_forward_limit DECIMAL(5,2) NOT NULL DEFAULT 0,
  allow_carry_forward TINYINT(1) NOT NULL DEFAULT 0,
  allow_half_day TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_leave_policies_leave_type (leave_type)
);

INSERT INTO leave_policies (
  leave_type,
  annual_allowance,
  monthly_accrual,
  carry_forward_limit,
  allow_carry_forward,
  allow_half_day
) VALUES
  ('Casual Leave', 12.00, 1.00, 0.00, 0, 1),
  ('Sick Leave', 12.00, 1.00, 0.00, 0, 1),
  ('Earned Leave', 18.00, 1.50, 6.00, 1, 1)
ON DUPLICATE KEY UPDATE leave_type = VALUES(leave_type);
