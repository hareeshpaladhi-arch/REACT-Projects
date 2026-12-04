import express from "express";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";

const router = express.Router();

const selectTimesheet = `
  SELECT timesheet_id,
         DATE_FORMAT(work_date, '%Y-%m-%d') AS work_date,
         project_name,
         task_title,
         task_description,
         TIME_FORMAT(check_in, '%H:%i') AS check_in,
         TIME_FORMAT(check_out, '%H:%i') AS check_out,
         COALESCE(break_minutes, 0) AS break_minutes,
         COALESCE(working_hours, 0) AS working_hours,
         status
  FROM employee_timesheet
`;

const statusNames = {
  PENDING: "Pending",
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

function mapTimesheet(row) {
  const status = String(row.status || "Pending").toUpperCase();

  return {
    id: String(row.timesheet_id),
    date: row.work_date,
    project: row.project_name || "",
    task: row.task_title || "",
    description: row.task_description || "",
    startTime: row.check_in || "",
    endTime: row.check_out || "",
    breakTime: Number(row.break_minutes) || 0,
    hours: Number(row.working_hours) || 0,
    status: statusNames[status] || status,
  };
}

function validateTimesheet(body) {
  const date = typeof body.date === "string" ? body.date : "";
  const project = typeof body.project === "string" ? body.project.trim() : "";
  const task = typeof body.task === "string" ? body.task.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const startTime =
    typeof body.startTime === "string" ? body.startTime : "";
  const endTime = typeof body.endTime === "string" ? body.endTime : "";
  const breakTime = Number(body.breakTime);
  const parsedDate = new Date(`${date}T00:00:00Z`);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    !project ||
    project.length > 150 ||
    !task ||
    task.length > 200 ||
    description.length > 500 ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endTime) ||
    !Number.isInteger(breakTime) ||
    breakTime < 0 ||
    breakTime > 1440
  ) {
    return { error: "Enter valid date, project, task, times, and break length." };
  }

  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  let workedMinutes =
    endHour * 60 + endMinute - (startHour * 60 + startMinute);

  if (workedMinutes < 0) workedMinutes += 24 * 60;
  workedMinutes -= breakTime;

  if (workedMinutes <= 0) {
    return { error: "Working time must be greater than the break length." };
  }

  return {
    value: {
      date,
      project,
      task,
      description,
      startTime,
      endTime,
      breakTime,
      hours: Number((workedMinutes / 60).toFixed(2)),
    },
  };
}

function isValidId(id) {
  return /^\d+$/.test(id);
}

router.get("/projects", requireAuth, async (_request, response) => {
  try {
    const [rows] = await pool.execute(
      `SELECT project_name
       FROM worksync_projects
       WHERE active_flag = 'Y'
       ORDER BY project_name`
    );

    response.json(rows.map(row => row.project_name));
  } catch (error) {
    console.error("Timesheet project load error:", error);
    response.status(500).json({ message: "Unable to load projects" });
  }
});

router.get("/", requireAuth, async (request, response) => {
  try {
    const [rows] = await pool.execute(
      `${selectTimesheet}
       WHERE employee_id = ?
       ORDER BY work_date DESC, timesheet_id DESC`,
      [request.auth.employeeId]
    );

    response.json(rows.map(mapTimesheet));
  } catch (error) {
    console.error("Timesheet load error:", error);
    response.status(500).json({ message: "Unable to load timesheets" });
  }
});

router.post("/", requireAuth, async (request, response) => {
  const validation = validateTimesheet(request.body || {});
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  const entry = validation.value;

  try {
    const [result] = await pool.execute(
      `INSERT INTO employee_timesheet
        (employee_id, work_date, project_name, task_title, task_description,
         check_in, check_out, break_minutes, working_hours, status, created_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', CURRENT_TIMESTAMP)`,
      [
        request.auth.employeeId,
        entry.date,
        entry.project,
        entry.task,
        entry.description,
        entry.startTime,
        entry.endTime,
        entry.breakTime,
        entry.hours,
      ]
    );
    const [rows] = await pool.execute(
      `${selectTimesheet}
       WHERE timesheet_id = ? AND employee_id = ?
       LIMIT 1`,
      [result.insertId, request.auth.employeeId]
    );

    response.status(201).json(mapTimesheet(rows[0]));
  } catch (error) {
    console.error("Timesheet create error:", error);
    response.status(500).json({ message: "Unable to save timesheet" });
  }
});

router.put("/:id", requireAuth, async (request, response) => {
  if (!isValidId(request.params.id)) {
    return response.status(400).json({ message: "Invalid timesheet ID" });
  }

  const validation = validateTimesheet(request.body || {});
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  const entry = validation.value;

  try {
    const [result] = await pool.execute(
      `UPDATE employee_timesheet
       SET work_date = ?, project_name = ?, task_title = ?,
           task_description = ?, check_in = ?, check_out = ?,
           break_minutes = ?, working_hours = ?, updated_date = CURRENT_TIMESTAMP
       WHERE timesheet_id = ? AND employee_id = ?
         AND UPPER(COALESCE(status, 'PENDING')) <> 'APPROVED'`,
      [
        entry.date,
        entry.project,
        entry.task,
        entry.description,
        entry.startTime,
        entry.endTime,
        entry.breakTime,
        entry.hours,
        request.params.id,
        request.auth.employeeId,
      ]
    );

    if (result.affectedRows === 0) {
      const [approvedRows] = await pool.execute(
        `SELECT timesheet_id
         FROM employee_timesheet
         WHERE timesheet_id = ? AND employee_id = ?
           AND UPPER(COALESCE(status, 'PENDING')) = 'APPROVED'
         LIMIT 1`,
        [request.params.id, request.auth.employeeId]
      );
      if (approvedRows.length > 0) {
        return response.status(409).json({
          message: "Approved timesheet entries cannot be changed.",
        });
      }

      return response.status(404).json({ message: "Timesheet entry not found" });
    }

    const [rows] = await pool.execute(
      `${selectTimesheet}
       WHERE timesheet_id = ? AND employee_id = ?
       LIMIT 1`,
      [request.params.id, request.auth.employeeId]
    );

    response.json(mapTimesheet(rows[0]));
  } catch (error) {
    console.error("Timesheet update error:", error);
    response.status(500).json({ message: "Unable to update timesheet" });
  }
});

router.delete("/:id", requireAuth, async (request, response) => {
  if (!isValidId(request.params.id)) {
    return response.status(400).json({ message: "Invalid timesheet ID" });
  }

  try {
    const [result] = await pool.execute(
      `DELETE FROM employee_timesheet
       WHERE timesheet_id = ? AND employee_id = ?
         AND UPPER(COALESCE(status, 'PENDING')) <> 'APPROVED'`,
      [request.params.id, request.auth.employeeId]
    );

    if (result.affectedRows === 0) {
      const [approvedRows] = await pool.execute(
        `SELECT timesheet_id
         FROM employee_timesheet
         WHERE timesheet_id = ? AND employee_id = ?
           AND UPPER(COALESCE(status, 'PENDING')) = 'APPROVED'
         LIMIT 1`,
        [request.params.id, request.auth.employeeId]
      );
      if (approvedRows.length > 0) {
        return response.status(409).json({
          message: "Approved timesheet entries cannot be removed.",
        });
      }

      return response.status(404).json({ message: "Timesheet entry not found" });
    }

    response.json({ message: "Timesheet entry deleted" });
  } catch (error) {
    console.error("Timesheet delete error:", error);
    response.status(500).json({ message: "Unable to delete timesheet" });
  }
});

export default router;
