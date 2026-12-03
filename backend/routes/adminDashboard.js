import express from "express";
import requireAdmin from "../middleware/requireAdmin.js";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";

const router = express.Router();

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === value
  );
}

function getDefaultDateRange() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");

  return {
    startDate: `${year}-${month}-01`,
    endDate: [
      year,
      month,
      String(today.getDate()).padStart(2, "0"),
    ].join("-"),
  };
}

function getNextDate(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

router.get("/", requireAuth, requireAdmin, async (request, response) => {
  const queryStartDate = request.query.startDate;
  const queryEndDate = request.query.endDate;
  const defaultRange = getDefaultDateRange();
  const startDate = queryStartDate ?? defaultRange.startDate;
  const endDate = queryEndDate ?? defaultRange.endDate;

  if (
    !isValidDate(startDate) ||
    !isValidDate(endDate) ||
    startDate > endDate
  ) {
    return response.status(400).json({
      message: "Enter a valid date range with the start date on or before the end date.",
    });
  }

  const endDateExclusive = getNextDate(endDate);

  try {
    const [timesheetRows, fillRows, leaveRows] = await Promise.all([
      pool.execute(
        `SELECT e.employee_id, e.employee_name, e.department,
                COUNT(t.timesheet_id) AS entry_count,
                COALESCE(SUM(t.working_hours), 0) AS total_hours,
                COALESCE(SUM(
                  CASE WHEN UPPER(COALESCE(t.status, '')) = 'APPROVED'
                       THEN t.working_hours ELSE 0 END
                ), 0) AS approved_hours,
                COALESCE(SUM(
                  CASE WHEN UPPER(COALESCE(t.status, '')) IN ('PENDING', 'SUBMITTED')
                       THEN t.working_hours ELSE 0 END
                ), 0) AS pending_hours
         FROM employees e
         LEFT JOIN employee_timesheet t
           ON t.employee_id = e.employee_id
           AND t.work_date >= ? AND t.work_date < ?
         WHERE UPPER(TRIM(COALESCE(e.role, ''))) <> 'ADMIN'
           AND LOWER(TRIM(COALESCE(e.employee_name, ''))) <> 'rahul kumar'
         GROUP BY e.employee_id, e.employee_name, e.department
         ORDER BY e.employee_name, e.employee_id`,
        [startDate, endDateExclusive]
      ),
      pool.execute(
        `SELECT e.employee_id, e.employee_name,
                DATE_FORMAT(t.work_date, '%Y-%m-%d') AS work_date,
                COUNT(t.timesheet_id) AS entry_count,
                SUM(CASE WHEN UPPER(COALESCE(t.status, '')) = 'DRAFT'
                         THEN 1 ELSE 0 END) AS draft_count,
                SUM(CASE WHEN UPPER(COALESCE(t.status, '')) = 'PENDING'
                         THEN 1 ELSE 0 END) AS pending_count,
                SUM(CASE WHEN UPPER(COALESCE(t.status, '')) = 'SUBMITTED'
                         THEN 1 ELSE 0 END) AS submitted_count,
                SUM(CASE WHEN UPPER(COALESCE(t.status, '')) = 'APPROVED'
                         THEN 1 ELSE 0 END) AS approved_count,
                SUM(CASE WHEN UPPER(COALESCE(t.status, '')) = 'REJECTED'
                         THEN 1 ELSE 0 END) AS rejected_count,
                SUM(CASE WHEN UPPER(COALESCE(t.status, ''))
                               NOT IN ('DRAFT', 'PENDING', 'SUBMITTED', 'APPROVED', 'REJECTED')
                         THEN 1 ELSE 0 END) AS other_count
         FROM employee_timesheet t
         JOIN employees e ON e.employee_id = t.employee_id
         WHERE t.work_date >= ? AND t.work_date < ?
           AND UPPER(TRIM(COALESCE(e.role, ''))) <> 'ADMIN'
           AND LOWER(TRIM(COALESCE(e.employee_name, ''))) <> 'rahul kumar'
         GROUP BY e.employee_id, e.employee_name, t.work_date
         ORDER BY t.work_date, e.employee_name, e.employee_id`,
        [startDate, endDateExclusive]
      ),
      pool.execute(
        `SELECT COALESCE(NULLIF(TRIM(leave_type), ''), 'Unspecified') AS type,
                COUNT(*) AS request_count,
                COALESCE(SUM(total_days), 0) AS total_days,
                COALESCE(SUM(
                  CASE WHEN UPPER(COALESCE(status, 'PENDING')) = 'APPROVED'
                       THEN total_days ELSE 0 END
                ), 0) AS approved_days,
                SUM(CASE WHEN UPPER(COALESCE(status, 'PENDING')) IN ('PENDING', 'SUBMITTED')
                         THEN 1 ELSE 0 END) AS pending_count,
                SUM(CASE WHEN UPPER(COALESCE(status, 'PENDING')) = 'APPROVED'
                         THEN 1 ELSE 0 END) AS approved_count,
                SUM(CASE WHEN UPPER(COALESCE(status, 'PENDING')) = 'REJECTED'
                         THEN 1 ELSE 0 END) AS rejected_count,
                SUM(CASE WHEN UPPER(COALESCE(status, 'PENDING')) = 'CANCELLED'
                         THEN 1 ELSE 0 END) AS cancelled_count
         FROM employee_leave
         GROUP BY COALESCE(NULLIF(TRIM(leave_type), ''), 'Unspecified')
         ORDER BY type`
      ),
    ]);

    response.json({
      timesheets: timesheetRows[0].map(row => ({
        employeeId: String(row.employee_id),
        employeeName: row.employee_name || "",
        department: row.department || "",
        entries: Number(row.entry_count) || 0,
        totalHours: Number(row.total_hours) || 0,
        approvedHours: Number(row.approved_hours) || 0,
        pendingHours: Number(row.pending_hours) || 0,
      })),
      dailyTimesheets: fillRows[0].map(row => ({
        employeeId: String(row.employee_id),
        employeeName: row.employee_name || "",
        date: row.work_date,
        entries: Number(row.entry_count) || 0,
        statuses: {
          draft: Number(row.draft_count) || 0,
          pending: Number(row.pending_count) || 0,
          submitted: Number(row.submitted_count) || 0,
          approved: Number(row.approved_count) || 0,
          rejected: Number(row.rejected_count) || 0,
          other: Number(row.other_count) || 0,
        },
      })),
      leaves: leaveRows[0].map(row => ({
        type: row.type,
        requests: Number(row.request_count) || 0,
        totalDays: Number(row.total_days) || 0,
        approvedDays: Number(row.approved_days) || 0,
        pending: Number(row.pending_count) || 0,
        approved: Number(row.approved_count) || 0,
        rejected: Number(row.rejected_count) || 0,
        cancelled: Number(row.cancelled_count) || 0,
      })),
    });
  } catch (error) {
    console.error("Admin dashboard load error:", error);
    response.status(500).json({ message: "Unable to load admin dashboard" });
  }
});

export default router;
