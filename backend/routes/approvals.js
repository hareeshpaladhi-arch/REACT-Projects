import express from "express";
import requireAdmin from "../middleware/requireAdmin.js";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";

const router = express.Router();

const statusNames = {
  PENDING: "Pending",
  SUBMITTED: "Pending",
  DRAFT: "Draft",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

function formatDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function mapStatus(value) {
  const status = String(value || "PENDING").toUpperCase();
  return statusNames[status] || status;
}

function mapLeave(row) {
  const from = formatDate(row.from_date);
  const to = formatDate(row.to_date);
  const status = mapStatus(row.status);

  return {
    id: `leave-${row.id}`,
    recordId: String(row.id),
    category: "Leave",
    employee: row.employee_name || row.employee_username || "Unknown employee",
    employeeId: String(row.employee_id || row.employee_username || ""),
    department: row.department || "",
    type: row.leave_type || "Leave",
    from,
    to,
    days: Number(row.total_days) || 0,
    reason: row.reason || "",
    submitted: formatDate(row.submitted),
    status,
    actionDate: status === "Pending" ? "" : formatDate(row.updated_at),
  };
}

function mapTimesheet(row) {
  const date = formatDate(row.work_date);
  const status = mapStatus(row.status);
  const weekday = date
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: "UTC",
      })
    : "";
  const hours = Number(row.working_hours) || 0;

  return {
    id: `timesheet-${row.timesheet_id}`,
    recordId: String(row.timesheet_id),
    category: "Timesheet",
    employee: row.employee_name || String(row.employee_id || "Unknown employee"),
    employeeId: String(row.employee_id || ""),
    department: row.department || "",
    project: row.project_name || "",
    task: row.task_title || "",
    week: date,
    from: date,
    to: date,
    hours,
    submitted: formatDate(row.submitted),
    reason: row.task_description || "",
    status,
    actionDate: status === "Pending" ? "" : formatDate(row.updated_date),
    dailyHours: [{ day: weekday, date, hours }],
  };
}

function isValidId(id) {
  return /^\d+$/.test(id);
}

router.get("/", requireAuth, requireAdmin, async (_request, response) => {
  try {
    const [leaveRows, timesheetRows] = await Promise.all([
      pool.execute(
        `SELECT l.id, l.employee_username, l.leave_type, l.from_date,
                l.to_date, l.total_days, l.reason, l.status, l.created_at AS submitted,
                l.updated_at,
                e.employee_id, e.employee_name, e.department
         FROM employee_leave l
         LEFT JOIN employees e
           ON e.email COLLATE utf8mb4_unicode_ci =
              l.employee_username COLLATE utf8mb4_unicode_ci
           OR CAST(e.employee_id AS CHAR) COLLATE utf8mb4_unicode_ci =
              l.employee_username COLLATE utf8mb4_unicode_ci
           OR e.employee_name COLLATE utf8mb4_unicode_ci =
              l.employee_username COLLATE utf8mb4_unicode_ci
         ORDER BY l.created_at DESC, l.id DESC`
      ),
      pool.execute(
        `SELECT t.timesheet_id, t.employee_id, t.work_date, t.project_name,
                t.task_title, t.task_description, t.working_hours, t.status,
                t.created_date AS submitted, t.updated_date,
                e.employee_name, e.department
         FROM employee_timesheet t
         LEFT JOIN employees e ON e.employee_id = t.employee_id
         ORDER BY t.created_date DESC, t.timesheet_id DESC`
      ),
    ]);

    const [leaves] = leaveRows;
    const [timesheets] = timesheetRows;
    const requests = [
      ...leaves.map(mapLeave),
      ...timesheets.map(mapTimesheet),
    ].sort((left, right) => right.submitted.localeCompare(left.submitted));

    response.json(requests);
  } catch (error) {
    console.error("Approval requests load error:", error);
    response.status(500).json({ message: "Unable to load approval requests" });
  }
});

router.patch(
  "/:category/:id",
  requireAuth,
  requireAdmin,
  async (request, response) => {
    const category = String(request.params.category).toLowerCase();
    const { id } = request.params;
    const status = request.body?.status;

    if (!["leave", "timesheet"].includes(category) || !isValidId(id)) {
      return response.status(400).json({ message: "Invalid approval request" });
    }

    if (!["Approved", "Rejected"].includes(status)) {
      return response.status(400).json({
        message: "Status must be Approved or Rejected",
      });
    }

    const table = category === "leave" ? "employee_leave" : "employee_timesheet";
    const idColumn = category === "leave" ? "id" : "timesheet_id";
    const updatedColumn = category === "leave" ? "updated_at" : "updated_date";

    try {
      const [result] = await pool.execute(
        `UPDATE ${table}
         SET status = ?, ${updatedColumn} = CURRENT_TIMESTAMP
         WHERE ${idColumn} = ?
           AND UPPER(COALESCE(status, 'PENDING')) IN ('PENDING', 'SUBMITTED')`,
        [status.toUpperCase(), id]
      );

      if (result.affectedRows === 0) {
        const [rows] = await pool.execute(
          `SELECT status FROM ${table} WHERE ${idColumn} = ? LIMIT 1`,
          [id]
        );

        if (rows.length === 0) {
          return response.status(404).json({ message: "Approval request not found" });
        }

        return response.status(409).json({
          message: "This request has already been reviewed",
        });
      }

      response.json({
        status,
        actionDate: new Date().toISOString().slice(0, 10),
      });
    } catch (error) {
      console.error("Approval status update error:", error);
      response.status(500).json({ message: "Unable to update approval status" });
    }
  }
);

export default router;
