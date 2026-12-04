import bcrypt from "bcrypt";
import express from "express";
import { Buffer } from "node:buffer";
import { pool } from "../db.js";
import { createSessionToken } from "../sessionTokens.js";
import requireAuth, {
  requirePasswordChangeAuth,
} from "../middleware/requireAuth.js";

const router = express.Router();
const PROFILE_IMAGE_MAX_BYTES = 1024 * 1024;
const MAX_BCRYPT_PASSWORD_BYTES = 72;

const profileQuery = `SELECT employee_id, employee_name, email, department,
                             designation,
                             DATE_FORMAT(joining_date, '%Y-%m-%d') AS joining_date,
                             role, profile_image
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
    profileImage: employee.profile_image || "",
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

  const profileImageProvided = Object.prototype.hasOwnProperty.call(
    body,
    "profileImage"
  );
  let profileImage = null;
  if (
    profileImageProvided &&
    body.profileImage !== null &&
    body.profileImage !== ""
  ) {
    if (typeof body.profileImage !== "string") {
      return { error: "Choose a valid profile image." };
    }

    const imageMatch = body.profileImage.match(
      /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/
    );
    if (!imageMatch || imageMatch[1].length % 4 !== 0) {
      return { error: "Profile images must be JPG, PNG, or WebP." };
    }

    const base64 = imageMatch[1];
    const paddingBytes = base64.endsWith("==")
      ? 2
      : base64.endsWith("=")
        ? 1
        : 0;
    const imageBytes = Math.floor(base64.length * 3 / 4) - paddingBytes;
    if (imageBytes > PROFILE_IMAGE_MAX_BYTES) {
      return { error: "Profile images must be 1 MB or smaller." };
    }
    profileImage = body.profileImage;
  }

  return {
    value: {
      department: department || null,
      designation: designation || null,
      joiningDate: joiningDate || null,
      profileImage,
      profileImageProvided,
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
    if (profile.profileImageProvided) {
      await pool.execute(
        `UPDATE employees
         SET department = ?, designation = ?, joining_date = ?, profile_image = ?
         WHERE employee_id = ?`,
        [
          profile.department,
          profile.designation,
          profile.joiningDate,
          profile.profileImage,
          request.auth.employeeId,
        ]
      );
    } else {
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
    }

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

router.post("/update-password", requireAuth, async (request, response) => {
  const { currentPassword, newPassword } = request.body || {};
  if (
    typeof currentPassword !== "string" ||
    currentPassword.length === 0 ||
    Buffer.byteLength(currentPassword) > MAX_BCRYPT_PASSWORD_BYTES
  ) {
    return response.status(400).json({ message: "Enter your current password." });
  }
  if (
    typeof newPassword !== "string" ||
    newPassword.length < 12 ||
    Buffer.byteLength(newPassword) > MAX_BCRYPT_PASSWORD_BYTES
  ) {
    return response.status(400).json({
      message: "Your new password must be at least 12 characters and no more than 72 bytes.",
    });
  }

  try {
    const [rows] = await pool.execute(
      "SELECT password FROM employees WHERE employee_id = ? LIMIT 1",
      [request.auth.employeeId]
    );
    if (rows.length === 0) {
      return response.status(404).json({ message: "Employee not found." });
    }
    if (!(await bcrypt.compare(currentPassword, rows[0].password))) {
      return response.status(400).json({ message: "Current password is incorrect." });
    }
    if (await bcrypt.compare(newPassword, rows[0].password)) {
      return response.status(400).json({
        message: "Choose a new password different from your current password.",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        "UPDATE employees SET password = ? WHERE employee_id = ?",
        [hashedPassword, request.auth.employeeId]
      );
      await connection.execute(
        `UPDATE employee_sessions
         SET revoked_at = UTC_TIMESTAMP()
         WHERE employee_id = ? AND session_id <> ? AND revoked_at IS NULL`,
        [String(request.auth.employeeId), request.auth.sid]
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return response.json({ message: "Password changed successfully." });
  } catch (error) {
    console.error("Password update error:", error);
    return response.status(500).json({ message: "Unable to change password." });
  }
});

router.post("/change-password", requirePasswordChangeAuth, async (request, response) => {
  const { newPassword } = request.body || {};
  if (
    typeof newPassword !== "string" ||
    newPassword.length < 12 ||
    Buffer.byteLength(newPassword) > MAX_BCRYPT_PASSWORD_BYTES
  ) {
    return response.status(400).json({
      message: "Your new password must be at least 12 characters and no more than 72 bytes."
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
    const connection = await pool.getConnection();
    let result;
    try {
      await connection.beginTransaction();
      [result] = await connection.execute(
        `UPDATE employees
         SET password = ?, must_change_password = 0
         WHERE employee_id = ? AND must_change_password = 1`,
        [hashedPassword, request.auth.employeeId]
      );
      if (result.affectedRows === 1) {
        await connection.execute(
          `UPDATE employee_sessions
           SET revoked_at = UTC_TIMESTAMP()
           WHERE employee_id = ? AND revoked_at IS NULL`,
          [String(request.auth.employeeId)]
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    if (result.affectedRows !== 1) {
      return response.status(409).json({
        message: "This account no longer requires a password change."
      });
    }

    const employee = rows[0];
    const token = await createSessionToken(
      employee,
      request.get("user-agent")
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
    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {};
    const { email, password } = body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Email and password are required"
      });
    }
    if (
      email.trim().length > 254 ||
      Buffer.byteLength(password) > MAX_BCRYPT_PASSWORD_BYTES
    ) {
      return res.status(400).json({
        message: "Email or password is not valid."
      });
    }

    // Find employee from database
    const [rows] = await pool.execute(
      `SELECT employee_id, employee_name, email, password, department,
              designation, role, joining_date, annual_leave, sick_leave,
              casual_leave, must_change_password
       FROM employees
       WHERE email = ?
       LIMIT 1`,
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
    const token = await createSessionToken(
      employee,
      req.get("user-agent"),
      mustChangePassword ? { mustChangePassword: true } : {}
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