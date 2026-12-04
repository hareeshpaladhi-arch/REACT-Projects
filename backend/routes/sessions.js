import express from "express";
import { pool } from "../db.js";
import requireAuth from "../middleware/requireAuth.js";

const router = express.Router();
const SESSION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function describeDevice(userAgent = "") {
  const browser = /Edg\//.test(userAgent)
    ? "Microsoft Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Chrome\//.test(userAgent)
          ? "Chrome"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Unknown browser";
  const device = /iPhone|iPad|iPod/.test(userAgent)
    ? "iOS"
    : /Android/.test(userAgent)
      ? "Android"
      : /Windows NT/.test(userAgent)
        ? "Windows"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "Unknown device";

  return `${browser} on ${device}`;
}

router.get("/", requireAuth, async (request, response) => {
  try {
    const [rows] = await pool.execute(
      `SELECT session_id, user_agent,
              DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at,
              DATE_FORMAT(last_seen_at, '%Y-%m-%dT%H:%i:%sZ') AS last_seen_at,
              DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%sZ') AS expires_at,
              session_id = ? AS is_current
       FROM employee_sessions
       WHERE employee_id = ? AND revoked_at IS NULL
         AND expires_at > UTC_TIMESTAMP()
       ORDER BY is_current DESC, last_seen_at DESC`,
      [request.auth.sid, String(request.auth.employeeId)]
    );

    return response.json({
      sessions: rows.map(session => ({
        sessionId: session.session_id,
        deviceName: describeDevice(session.user_agent),
        createdAt: session.created_at,
        lastSeenAt: session.last_seen_at,
        expiresAt: session.expires_at,
        isCurrent: Boolean(session.is_current),
      })),
    });
  } catch (error) {
    console.error("Session list error:", error);
    return response.status(500).json({ message: "Unable to load sessions." });
  }
});

router.delete("/", requireAuth, async (request, response) => {
  try {
    const [result] = await pool.execute(
      `UPDATE employee_sessions
       SET revoked_at = UTC_TIMESTAMP()
       WHERE employee_id = ? AND session_id <> ? AND revoked_at IS NULL
         AND expires_at > UTC_TIMESTAMP()`,
      [String(request.auth.employeeId), request.auth.sid]
    );

    return response.json({
      message: "Other sessions signed out.",
      revokedCount: result.affectedRows,
    });
  } catch (error) {
    console.error("Revoke other sessions error:", error);
    return response.status(500).json({
      message: "Unable to sign out other sessions.",
    });
  }
});

router.delete("/:sessionId", requireAuth, async (request, response) => {
  const { sessionId } = request.params;
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    return response.status(400).json({ message: "Invalid session ID." });
  }
  if (sessionId === request.auth.sid) {
    return response.status(400).json({
      message: "Use sign out to end the current session.",
    });
  }

  try {
    const [result] = await pool.execute(
      `UPDATE employee_sessions
       SET revoked_at = UTC_TIMESTAMP()
       WHERE session_id = ? AND employee_id = ? AND revoked_at IS NULL
         AND expires_at > UTC_TIMESTAMP()`,
      [sessionId, String(request.auth.employeeId)]
    );
    if (result.affectedRows !== 1) {
      return response.status(404).json({
        message: "Session not found or already signed out.",
      });
    }

    return response.json({ message: "Session signed out." });
  } catch (error) {
    console.error("Revoke session error:", error);
    return response.status(500).json({ message: "Unable to sign out session." });
  }
});

router.post("/logout", requireAuth, async (request, response) => {
  try {
    await pool.execute(
      `UPDATE employee_sessions
       SET revoked_at = UTC_TIMESTAMP()
       WHERE session_id = ? AND employee_id = ? AND revoked_at IS NULL`,
      [request.auth.sid, String(request.auth.employeeId)]
    );
    return response.json({ message: "Session signed out." });
  } catch (error) {
    console.error("Session logout error:", error);
    return response.status(500).json({ message: "Unable to sign out session." });
  }
});

export default router;
