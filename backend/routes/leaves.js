import express from "express";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";
import { createNotifications } from "../services/notifications.js";

const router = express.Router();

const selectLeave = `
  SELECT id,
         leave_type,
         DATE_FORMAT(from_date, '%Y-%m-%d') AS from_date,
         DATE_FORMAT(to_date, '%Y-%m-%d') AS to_date,
         total_days,
         reason,
         task_document,
         status
  FROM employee_leave
`;

const statusNames = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

const leaveTypes = new Set([
  "Casual Leave",
  "Sick Leave",
  "Earned Leave",
]);

const balanceColumns = {
  "Casual Leave": "casual_leave",
  "Sick Leave": "sick_leave",
  "Earned Leave": "annual_leave",
};

function mapLeave(row) {
  const status = String(row.status || "Pending").toUpperCase();

  return {
    id: String(row.id),
    type: row.leave_type,
    from: row.from_date,
    to: row.to_date,
    days: Number(row.total_days) || 0,
    reason: row.reason || "",
    attachment: row.task_document || null,
    status: statusNames[status] || status,
  };
}

function calculateLeaveDays(from, to) {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  let days = 0;

  while (start <= end) {
    const weekday = start.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days++;
    start.setUTCDate(start.getUTCDate() + 1);
  }

  return days;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function validateLeave(body) {
  const type = typeof body.type === "string" ? body.type : "";
  const from = typeof body.from === "string" ? body.from : "";
  const to = typeof body.to === "string" ? body.to : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const attachment =
    typeof body.attachment === "string" ? body.attachment.trim() : "";

  if (!leaveTypes.has(type)) {
    return { error: "Select a valid leave type." };
  }
  if (!isValidDate(from) || !isValidDate(to) || to < from) {
    return { error: "Enter a valid leave date range." };
  }
  if (!reason || reason.length > 1000) {
    return { error: "A reason of up to 1000 characters is required." };
  }
  if (attachment.length > 255) {
    return { error: "The document filename must be 255 characters or fewer." };
  }

  const days = calculateLeaveDays(from, to);
  if (days <= 0) {
    return { error: "Selected dates contain no working days." };
  }

  return {
    value: { type, from, to, reason, attachment: attachment || null, days },
  };
}

function getEmployeeKeys(employee) {
  return [
    employee.employee_id,
    employee.email,
    employee.employee_name,
  ];
}

async function findConflictingLeave(connection, keys, entry, excludeId = null) {
  const exclusion = excludeId === null ? "" : "AND id <> ?";
  const parameters = [
    ...keys,
    entry.to,
    entry.from,
  ];
  if (excludeId !== null) parameters.push(excludeId);

  const [rows] = await connection.execute(
    `SELECT id
     FROM employee_leave
     WHERE employee_username IN (?, ?, ?)
       AND UPPER(COALESCE(status, 'PENDING')) NOT IN ('REJECTED', 'CANCELLED')
       AND from_date <= ?
       AND to_date >= ?
       ${exclusion}
     LIMIT 1`,
    parameters
  );

  return rows.length > 0;
}

async function getPendingDays(connection, keys, type, excludeId = null) {
  const exclusion = excludeId === null ? "" : "AND id <> ?";
  const parameters = [...keys, type];
  if (excludeId !== null) parameters.push(excludeId);

  const [rows] = await connection.execute(
    `SELECT COALESCE(SUM(total_days), 0) AS pending_days
     FROM employee_leave
     WHERE employee_username IN (?, ?, ?)
       AND leave_type = ?
       AND UPPER(status) = 'PENDING'
       ${exclusion}`,
    parameters
  );

  return Number(rows[0].pending_days) || 0;
}

async function validateRequestAgainstBalance(
  connection,
  employee,
  keys,
  entry,
  excludeId = null
) {
  if (await findConflictingLeave(connection, keys, entry, excludeId)) {
    return "You already have a pending or approved leave request during these dates.";
  }

  const pendingDays = await getPendingDays(
    connection,
    keys,
    entry.type,
    excludeId
  );
  const available = Number(employee[balanceColumns[entry.type]]) || 0;

  if (pendingDays + entry.days > available) {
    return `Insufficient ${entry.type} balance. Available: ${Math.max(
      0,
      available - pendingDays
    )} days.`;
  }

  return null;
}

router.get("/", requireAuth, async (request, response) => {
  try {
    const [employees] = await pool.execute(
      `SELECT employee_id, employee_name, email,
              annual_leave, sick_leave, casual_leave
       FROM employees
       WHERE employee_id = ?
       LIMIT 1`,
      [request.auth.employeeId]
    );

    if (employees.length === 0) {
      return response.status(404).json({ message: "Employee not found" });
    }

    const employee = employees[0];
    const keys = getEmployeeKeys(employee);
    const year = new Date().getUTCFullYear();
    const [leaveRows, approvedRows] = await Promise.all([
      pool.execute(
        `${selectLeave}
         WHERE employee_username IN (?, ?, ?)
         ORDER BY from_date DESC, id DESC`,
        keys
      ),
      pool.execute(
        `SELECT leave_type, SUM(total_days) AS used_days
         FROM employee_leave
         WHERE employee_username IN (?, ?, ?)
           AND UPPER(status) = 'APPROVED'
           AND from_date >= ?
           AND from_date < ?
         GROUP BY leave_type`,
        [...keys, `${year}-01-01`, `${year + 1}-01-01`]
      ),
    ]);

    const [rows] = leaveRows;
    const [approved] = approvedRows;
    const usedByType = new Map(
      approved.map(row => [row.leave_type, Number(row.used_days) || 0])
    );
    const balances = [
      {
        name: "Casual Leave",
        remaining: Number(employee.casual_leave) || 0,
      },
      {
        name: "Sick Leave",
        remaining: Number(employee.sick_leave) || 0,
      },
      {
        name: "Earned Leave",
        remaining: Number(employee.annual_leave) || 0,
      },
    ].map(balance => {
      const used = usedByType.get(balance.name) || 0;
      const total = balance.remaining + used;

      return {
        ...balance,
        used,
        total,
        percentage: total ? Math.min(100, (used / total) * 100) : 0,
      };
    });

    response.json({
      leaves: rows.map(mapLeave),
      balances,
    });
  } catch (error) {
    console.error("Leave load error:", error);
    response.status(500).json({ message: "Unable to load leave data" });
  }
});

router.post("/", requireAuth, async (request, response) => {
  const validation = validateLeave(request.body || {});
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [employees] = await connection.execute(
      `SELECT employee_id, employee_name, email,
              annual_leave, sick_leave, casual_leave
       FROM employees
       WHERE employee_id = ?
       FOR UPDATE`,
      [request.auth.employeeId]
    );

    if (employees.length === 0) {
      await connection.rollback();
      return response.status(404).json({ message: "Employee not found" });
    }

    const employee = employees[0];
    const keys = getEmployeeKeys(employee);
    const conflict = await validateRequestAgainstBalance(
      connection,
      employee,
      keys,
      validation.value
    );

    if (conflict) {
      await connection.rollback();
      return response.status(409).json({ message: conflict });
    }

    const entry = validation.value;
    const [result] = await connection.execute(
      `INSERT INTO employee_leave
        (employee_username, leave_type, from_date, to_date,
         total_days, reason, task_document, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', CURRENT_TIMESTAMP)`,
      [
        employee.email,
        entry.type,
        entry.from,
        entry.to,
        entry.days,
        entry.reason,
        entry.attachment,
      ]
    );
    const [rows] = await connection.execute(
      `${selectLeave} WHERE id = ? AND employee_username = ? LIMIT 1`,
      [result.insertId, employee.email]
    );
    const [admins] = await connection.execute(
      `SELECT employee_id
       FROM employees
       WHERE UPPER(role) = 'ADMIN' AND employee_id <> ?`,
      [employee.employee_id]
    );

    await createNotifications(
      connection,
      admins.map(admin => admin.employee_id),
      {
        type: "LEAVE_SUBMITTED",
        title: "New leave request",
        message: `${employee.employee_name || employee.email} submitted a ${entry.type} request for ${entry.from} to ${entry.to}.`,
        relatedType: "LEAVE",
        relatedId: result.insertId,
      }
    );

    await connection.commit();
    response.status(201).json(mapLeave(rows[0]));
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Leave create error:", error);
    response.status(500).json({ message: "Unable to submit leave request" });
  } finally {
    if (connection) connection.release();
  }
});

router.put("/:id", requireAuth, async (request, response) => {
  if (!/^\d+$/.test(request.params.id)) {
    return response.status(400).json({ message: "Invalid leave request ID" });
  }

  const validation = validateLeave(request.body || {});
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [employees] = await connection.execute(
      `SELECT employee_id, employee_name, email,
              annual_leave, sick_leave, casual_leave
       FROM employees
       WHERE employee_id = ?
       FOR UPDATE`,
      [request.auth.employeeId]
    );

    if (employees.length === 0) {
      await connection.rollback();
      return response.status(404).json({ message: "Employee not found" });
    }

    const employee = employees[0];
    const keys = getEmployeeKeys(employee);
    const [ownedRows] = await connection.execute(
      `SELECT id, status
       FROM employee_leave
       WHERE id = ? AND employee_username IN (?, ?, ?)
       LIMIT 1`,
      [request.params.id, ...keys]
    );

    if (ownedRows.length === 0) {
      await connection.rollback();
      return response.status(404).json({ message: "Leave request not found" });
    }
    if (String(ownedRows[0].status).toUpperCase() !== "PENDING") {
      await connection.rollback();
      return response.status(409).json({
        message: "Only pending leave requests can be edited",
      });
    }

    const conflict = await validateRequestAgainstBalance(
      connection,
      employee,
      keys,
      validation.value,
      request.params.id
    );

    if (conflict) {
      await connection.rollback();
      return response.status(409).json({ message: conflict });
    }

    const entry = validation.value;
    await connection.execute(
      `UPDATE employee_leave
       SET leave_type = ?, from_date = ?, to_date = ?, total_days = ?,
           reason = ?, task_document = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND employee_username IN (?, ?, ?)`,
      [
        entry.type,
        entry.from,
        entry.to,
        entry.days,
        entry.reason,
        entry.attachment,
        request.params.id,
        ...keys,
      ]
    );
    const [rows] = await connection.execute(
      `${selectLeave}
       WHERE id = ? AND employee_username IN (?, ?, ?)
       LIMIT 1`,
      [request.params.id, ...keys]
    );

    await connection.commit();
    response.json(mapLeave(rows[0]));
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Leave update error:", error);
    response.status(500).json({ message: "Unable to update leave request" });
  } finally {
    if (connection) connection.release();
  }
});

router.patch("/:id/cancel", requireAuth, async (request, response) => {
  if (!/^\d+$/.test(request.params.id)) {
    return response.status(400).json({ message: "Invalid leave request ID" });
  }

  try {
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

    const [result] = await pool.execute(
      `UPDATE employee_leave
       SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND employee_username IN (?, ?, ?)
         AND UPPER(status) = 'PENDING'`,
      [request.params.id, ...getEmployeeKeys(employees[0])]
    );

    if (result.affectedRows === 0) {
      return response.status(404).json({
        message: "Pending leave request not found",
      });
    }

    const [rows] = await pool.execute(
      `${selectLeave}
       WHERE id = ?
       LIMIT 1`,
      [request.params.id]
    );
    response.json(mapLeave(rows[0]));
  } catch (error) {
    console.error("Leave cancel error:", error);
    response.status(500).json({ message: "Unable to cancel leave request" });
  }
});

router.delete("/:id", requireAuth, async (request, response) => {
  if (!/^\d+$/.test(request.params.id)) {
    return response.status(400).json({ message: "Invalid leave request ID" });
  }

  try {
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

    const [result] = await pool.execute(
      `DELETE FROM employee_leave
       WHERE id = ? AND employee_username IN (?, ?, ?)`,
      [request.params.id, ...getEmployeeKeys(employees[0])]
    );

    if (result.affectedRows === 0) {
      return response.status(404).json({ message: "Leave record not found" });
    }

    response.json({ message: "Leave record deleted" });
  } catch (error) {
    console.error("Leave delete error:", error);
    response.status(500).json({ message: "Unable to delete leave record" });
  }
});

export default router;
