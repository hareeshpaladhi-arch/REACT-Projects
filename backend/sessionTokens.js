import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import process from "node:process";
import { pool } from "./db.js";

export async function createSessionToken(employee, userAgent, extraClaims = {}) {
  const sessionId = randomUUID();
  const safeUserAgent =
    typeof userAgent === "string" ? userAgent.slice(0, 512) : "";

  await pool.execute(
    `DELETE FROM employee_sessions
     WHERE expires_at <= UTC_TIMESTAMP()
        OR revoked_at <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)`
  );
  await pool.execute(
    `INSERT INTO employee_sessions
       (session_id, employee_id, user_agent, created_at, last_seen_at, expires_at)
     VALUES (?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(),
             DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR))`,
    [sessionId, String(employee.employee_id), safeUserAgent]
  );

  return jwt.sign(
    {
      employeeId: employee.employee_id,
      email: employee.email,
      role: employee.role,
      ...extraClaims,
      sid: sessionId,
    },
    process.env.JWT_SECRET,
    { expiresIn: "8h", algorithm: "HS256" }
  );
}
