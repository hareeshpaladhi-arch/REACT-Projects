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
    const claims = jwt.verify(token, process.env.JWT_SECRET);
    if (!claims || typeof claims !== "object" || !claims.employeeId) {
      response.status(401).json({ message: "Invalid or expired token" });
      return null;
    }

    return claims;
  } catch {
    response.status(401).json({ message: "Invalid or expired token" });
    return null;
  }
}

async function loadPasswordChangeStatus(employeeId) {
  const [rows] = await pool.execute(
    "SELECT must_change_password FROM employees WHERE employee_id = ? LIMIT 1",
    [employeeId]
  );
  return rows[0]?.must_change_password;
}

export async function requirePasswordChangeAuth(request, response, next) {
  const claims = authenticate(request, response);
  if (!claims) return;

  try {
    const mustChangePassword = await loadPasswordChangeStatus(claims.employeeId);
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
    const mustChangePassword = await loadPasswordChangeStatus(claims.employeeId);
    if (mustChangePassword === undefined) {
      return response.status(401).json({ message: "Employee account not found" });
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
