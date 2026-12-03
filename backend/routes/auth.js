import bcrypt from "bcrypt";
import express from "express";
import jwt from "jsonwebtoken";
import process from "node:process";
import { pool } from "../db.js";
import requireAuth, {
  requirePasswordChangeAuth,
} from "../middleware/requireAuth.js";

const router = express.Router();

const profileQuery = `SELECT employee_id, employee_name, email, department,
                             designation,
                             DATE_FORMAT(joining_date, '%Y-%m-%d') AS joining_date,
                             role
                      FROM employees
                      WHERE employee_id = ?
                      LIMIT 1`;

function mapEmployeeProfile(employee) {
  return {
    employeeId: employee.employee_id,
    employeeName: employee.employee_name || "",
    email: employee.email || "",
    department: employee.department || "",
    designation: employee.designation || "",
    joiningDate: employee.joining_date || "",
    role: employee.role || "",
  };
}

function validateProfile(body) {
  if (
    typeof body.department !== "string" ||
    typeof body.designation !== "string" ||
    typeof body.joiningDate !== "string"
  ) {
    return { error: "Department, designation, and joining date are required." };
  }

  const department = body.department.trim();
  const designation = body.designation.trim();
  const joiningDate = body.joiningDate.trim();

  if (department.length > 255 || designation.length > 255) {
    return { error: "Department and designation must be 255 characters or fewer." };
  }

  if (joiningDate) {
    const parsedDate = new Date(`${joiningDate}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== joiningDate
    ) {
      return { error: "Enter a valid joining date." };
    }
  }

  return {
    value: {
      department: department || null,
      designation: designation || null,
      joiningDate: joiningDate || null,
    },
  };
}

router.get("/profile", requireAuth, async (request, response) => {
  try {
    const [rows] = await pool.execute(profileQuery, [request.auth.employeeId]);
    if (rows.length === 0) {
      return response.status(404).json({ message: "Employee not found" });
    }

    response.json(mapEmployeeProfile(rows[0]));
  } catch (error) {
    console.error("Employee profile load error:", error);
    response.status(500).json({ message: "Unable to load employee profile" });
  }
});

router.put("/profile", requireAuth, async (request, response) => {
  const validation = validateProfile(request.body || {});
  if (validation.error) {
    return response.status(400).json({ message: validation.error });
  }

  const profile = validation.value;

  try {
    await pool.execute(
      `UPDATE employees
       SET department = ?, designation = ?, joining_date = ?
       WHERE employee_id = ?`,
      [
        profile.department,
        profile.designation,
        profile.joiningDate,
        request.auth.employeeId,
      ]
    );

    const [rows] = await pool.execute(profileQuery, [request.auth.employeeId]);
    if (rows.length === 0) {
      return response.status(404).json({ message: "Employee not found" });
    }

    response.json(mapEmployeeProfile(rows[0]));
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return response.status(409).json({
        message: "That email address is already assigned to another employee.",
      });
    }

    console.error("Employee profile update error:", error);
    response.status(500).json({ message: "Unable to update employee profile" });
  }
});

router.post("/change-password", requirePasswordChangeAuth, async (request, response) => {
  const { newPassword } = request.body || {};
  if (typeof newPassword !== "string" || newPassword.length < 12) {
    return response.status(400).json({
      message: "Your new password must be at least 12 characters long."
    });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT employee_id, email, role, password
       FROM employees
       WHERE employee_id = ? AND must_change_password = 1
       LIMIT 1`,
      [request.auth.employeeId]
    );

    if (rows.length === 0) {
      return response.status(409).json({
        message: "This account no longer requires a password change."
      });
    }

    if (await bcrypt.compare(newPassword, rows[0].password)) {
      return response.status(400).json({
        message: "Choose a password different from your temporary password."
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    const [result] = await pool.execute(
      `UPDATE employees
       SET password = ?, must_change_password = 0
       WHERE employee_id = ? AND must_change_password = 1`,
      [hashedPassword, request.auth.employeeId]
    );

    if (result.affectedRows !== 1) {
      return response.status(409).json({
        message: "This account no longer requires a password change."
      });
    }

    const employee = rows[0];
    const token = jwt.sign(
      {
        employeeId: employee.employee_id,
        email: employee.email,
        role: employee.role
      },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    return response.json({ message: "Password changed successfully.", token });
  } catch (error) {
    console.error("Password change error:", error);
    return response.status(500).json({
      message: "Unable to change password."
    });
  }
});

// LOGIN API
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required"
      });
    }

    // Find employee from database
    const [rows] = await pool.execute(
      `SELECT *
       FROM employees
       WHERE email = ?`,
      [email.trim().toLowerCase()]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        message: "Invalid email address or password"
      });
    }

    const employee = rows[0];
    const mustChangePassword = employee.must_change_password === 1;

    // Verify encrypted password
    const passwordMatch = await bcrypt.compare(
      password,
      employee.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        message: "Invalid email address or password"
      });
    }

    // Generate JWT
    const token = jwt.sign(
      {
        employeeId: employee.employee_id,
        email: employee.email,
        role: employee.role,
        ...(mustChangePassword ? { mustChangePassword: true } : {})
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "8h"
      }
    );

    // Return employee information
    res.status(200).json({
      message: "Login successful",
      token: token,
      mustChangePassword,

      employee: {
        employeeId: employee.employee_id,
        employeeName: employee.employee_name,
        email: employee.email,
        department: employee.department,
        designation: employee.designation,
        role: employee.role,
        joiningDate: employee.joining_date,

        leaveBalance: {
          annual: employee.annual_leave,
          sick: employee.sick_leave,
          casual: employee.casual_leave
        }
      }
    });

  } catch (error) {
    console.error("Login error:", error);

    res.status(500).json({
      message: "Internal server error"
    });
  }
});

export default router;