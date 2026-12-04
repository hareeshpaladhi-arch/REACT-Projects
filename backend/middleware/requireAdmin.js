import { pool } from "../db.js";

export default async function requireAdmin(request, response, next) {
  if (!request.auth?.employeeId) {
    return response.status(403).json({ message: "Administrator access required" });
  }

  try {
    const [rows] = await pool.execute(
      "SELECT role FROM employees WHERE employee_id = ? LIMIT 1",
      [request.auth.employeeId]
    );
    if (String(rows[0]?.role || "").trim().toLowerCase() !== "admin") {
      return response.status(403).json({ message: "Administrator access required" });
    }

    return next();
  } catch (error) {
    console.error("Administrator authorization error:", error);
    return response.status(500).json({
      message: "Unable to verify administrator access.",
    });
  }
}
