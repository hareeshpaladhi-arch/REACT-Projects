import express from "express";
import requireAdmin from "../middleware/requireAdmin.js";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";

const router = express.Router();

function mapPolicy(row) {
  return {
    id: Number(row.id),
    leaveType: row.leave_type,
    annualAllowance: Number(row.annual_allowance) || 0,
    monthlyAccrual: Number(row.monthly_accrual) || 0,
    carryForwardLimit: Number(row.carry_forward_limit) || 0,
    allowCarryForward: row.allow_carry_forward === 1,
    allowHalfDay: row.allow_half_day === 1,
    isActive: row.is_active === 1,
  };
}

function decimalInRange(value, maximum = 365) {
  return typeof value === "number"
    && Number.isFinite(value)
    && value >= 0
    && value <= maximum;
}

router.get("/", requireAuth, async (_request, response) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, leave_type, annual_allowance, monthly_accrual,
              carry_forward_limit, allow_carry_forward,
              allow_half_day, is_active
       FROM leave_policies
       WHERE is_active = 1
       ORDER BY
         CASE leave_type
           WHEN 'Casual Leave' THEN 1
           WHEN 'Sick Leave' THEN 2
           WHEN 'Earned Leave' THEN 3
           ELSE 4
         END,
         leave_type`
    );
    response.json({ policies: rows.map(mapPolicy) });
  } catch (error) {
    console.error("Leave policy load error:", error);
    response.status(500).json({ message: "Unable to load leave policies" });
  }
});

router.put("/:id", requireAuth, requireAdmin, async (request, response) => {
  const id = Number(request.params.id);
  const body = request.body || {};
  const annualAllowance = Number(body.annualAllowance);
  const monthlyAccrual = Number(body.monthlyAccrual);
  const carryForwardLimit = Number(body.carryForwardLimit);

  if (
    !Number.isInteger(id)
    || !decimalInRange(annualAllowance)
    || !decimalInRange(monthlyAccrual)
    || !decimalInRange(carryForwardLimit)
  ) {
    return response.status(400).json({
      message: "Leave policy values must be valid numbers between 0 and 365.",
    });
  }

  try {
    const [result] = await pool.execute(
      `UPDATE leave_policies
       SET annual_allowance = ?,
           monthly_accrual = ?,
           carry_forward_limit = ?,
           allow_carry_forward = ?,
           allow_half_day = ?,
           is_active = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        annualAllowance,
        monthlyAccrual,
        carryForwardLimit,
        body.allowCarryForward ? 1 : 0,
        body.allowHalfDay ? 1 : 0,
        body.isActive === false ? 0 : 1,
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return response.status(404).json({ message: "Leave policy not found" });
    }

    const [rows] = await pool.execute(
      `SELECT id, leave_type, annual_allowance, monthly_accrual,
              carry_forward_limit, allow_carry_forward,
              allow_half_day, is_active
       FROM leave_policies
       WHERE id = ?
       LIMIT 1`,
      [id]
    );
    response.json({ policy: mapPolicy(rows[0]) });
  } catch (error) {
    console.error("Leave policy update error:", error);
    response.status(500).json({ message: "Unable to update leave policy" });
  }
});

export default router;
