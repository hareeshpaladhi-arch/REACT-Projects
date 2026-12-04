import jwt from "jsonwebtoken";
import process from "node:process";
import { pool } from "../db.js";

function authenticate(request, response) {
  const authorization = request.get("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    response.status(401).json({ message: "Authentication required" });
    return null;
  }

  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
    const validSessionId =
      typeof claims?.sid === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        claims.sid
      );
    const validEmployeeId =
      typeof claims?.employeeId === "string"
        ? claims.employeeId.trim().length > 0
        : Number.isSafeInteger(claims?.employeeId) && claims.employeeId > 0;
    if (
      !claims ||
      typeof claims !== "object" ||
      !validSessionId ||
      !validEmployeeId ||
      !Number.isFinite(claims.exp)
    ) {
      response.status(401).json({ message: "Invalid or expired token" });
      return null;
    }

    return claims;
  } catch {
    response.status(401).json({ message: "Invalid or expired token" });
    return null;
  }
}

async function loadSessionStatus(employeeId, sessionId) {
  const [rows] = await pool.execute(
    `SELECT e.must_change_password
     FROM employees e
     INNER JOIN employee_sessions s ON s.employee_id = e.employee_id
     WHERE e.employee_id = ? AND s.session_id = ?
       AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP()
     LIMIT 1`,
    [employeeId, sessionId]
  );
  if (rows.length === 0) return null;

  await pool.execute(
    `UPDATE employee_sessions
     SET last_seen_at = UTC_TIMESTAMP()
     WHERE session_id = ? AND employee_id = ?
       AND last_seen_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE)
       AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()`,
    [sessionId, String(employeeId)]
  );
  return rows[0].must_change_password;
}

export async function requirePasswordChangeAuth(request, response, next) {
  const claims = authenticate(request, response);
  if (!claims) return;

  try {
    const mustChangePassword = await loadSessionStatus(
      claims.employeeId,
      claims.sid
    );
    if (mustChangePassword === null) {
      return response.status(401).json({ message: "Invalid or expired session" });
    }
    if (mustChangePassword !== 1 && mustChangePassword !== true) {
      return response.status(403).json({
        message: "Password change is not required for this account."
      });
    }

    request.auth = claims;
    return next();
  } catch (error) {
    console.error("Password change authorization error:", error);
    return response.status(500).json({
      message: "Unable to verify password change authorization."
    });
  }
}

export default async function requireAuth(request, response, next) {
  const claims = authenticate(request, response);
  if (!claims) return;

  try {
    const mustChangePassword = await loadSessionStatus(
      claims.employeeId,
      claims.sid
    );
    if (mustChangePassword === null) {
      return response.status(401).json({ message: "Invalid or expired session" });
    }

    if (Boolean(mustChangePassword) || claims.mustChangePassword === true) {
      return response.status(403).json({
        code: "PASSWORD_CHANGE_REQUIRED",
        message: "Change your password before continuing."
      });
    }

    request.auth = claims;
    return next();
  } catch (error) {
    console.error("Authentication status check error:", error);
    return response.status(500).json({
      message: "Unable to verify authentication status."
    });
  }
}
