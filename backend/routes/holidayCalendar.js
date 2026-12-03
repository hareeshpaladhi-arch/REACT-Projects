import express from "express";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";

const router = express.Router();

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function mapStatus(value) {
  const status = String(value || "PENDING").trim().toUpperCase();
  const labels = {
    PENDING: "Pending",
    SUBMITTED: "Submitted",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
  };

  return labels[status] || status;
}

router.get("/applications", requireAuth, async (request, response) => {
  const { startDate, endDate } = request.query;
  if (
    !isValidDate(startDate) ||
    !isValidDate(endDate) ||
    startDate > endDate
  ) {
    return response.status(400).json({
      message: "Enter a valid calendar date range.",
    });
  }

  const isAdmin =
    String(request.auth.role || "").trim().toLowerCase() === "admin";

  try {
    let rows;

    if (isAdmin) {
      [rows] = await pool.execute(
        `SELECT l.id, l.employee_username, l.leave_type,
                DATE_FORMAT(l.from_date, '%Y-%m-%d') AS from_date,
                DATE_FORMAT(l.to_date, '%Y-%m-%d') AS to_date,
                l.status, e.employee_id, e.employee_name
         FROM employee_leave l
         LEFT JOIN employees e
           ON e.email COLLATE utf8mb4_unicode_ci =
              l.employee_username COLLATE utf8mb4_unicode_ci
           OR CAST(e.employee_id AS CHAR) COLLATE utf8mb4_unicode_ci =
              l.employee_username COLLATE utf8mb4_unicode_ci
           OR e.employee_name COLLATE utf8mb4_unicode_ci =
              l.employee_username COLLATE utf8mb4_unicode_ci
         WHERE l.from_date <= ? AND l.to_date >= ?
         ORDER BY l.from_date, e.employee_name, l.id`,
        [endDate, startDate]
      );
    } else {
      const [employees] = await pool.execute(
        `SELECT employee_id, employee_name, email
         FROM employees
         WHERE employee_id = ?
         LIMIT 1`,
        [request.auth.employeeId]
      );

      if (employees.length === 0) {
        return response.status(404).json({ message: "Employee not found" });
      }

      const employee = employees[0];
      [rows] = await pool.execute(
        `SELECT id, employee_username, leave_type,
                DATE_FORMAT(from_date, '%Y-%m-%d') AS from_date,
                DATE_FORMAT(to_date, '%Y-%m-%d') AS to_date, status
         FROM employee_leave
         WHERE employee_username IN (?, ?, ?)
           AND from_date <= ? AND to_date >= ?
         ORDER BY from_date, id`,
        [
          employee.employee_id,
          employee.email,
          employee.employee_name,
          endDate,
          startDate,
        ]
      );
    }

    response.json(rows.map(row => ({
      id: String(row.id),
      employeeId: String(row.employee_id || row.employee_username || ""),
      employeeName: row.employee_name || row.employee_username || "Employee",
      type: row.leave_type || "Leave",
      from: row.from_date,
      to: row.to_date,
      status: mapStatus(row.status),
    })));
  } catch (error) {
    console.error("Holiday calendar applications load error:", error);
    response.status(500).json({
      message: "Unable to load leave applications for the calendar.",
    });
  }
});

export default router;
