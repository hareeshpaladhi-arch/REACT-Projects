import express from "express";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";

const router = express.Router();

router.get("/", requireAuth, async (request, response) => {
  try {
    const [notifications] = await pool.execute(
      `SELECT notification_id, type, title, message, related_type, related_id,
              is_read, created_at
       FROM notifications
       WHERE employee_id = ?
       ORDER BY created_at DESC, notification_id DESC
       LIMIT 50`,
      [request.auth.employeeId]
    );
    const [counts] = await pool.execute(
      `SELECT COUNT(*) AS unread_count
       FROM notifications
       WHERE employee_id = ? AND is_read = 0`,
      [request.auth.employeeId]
    );

    response.json({
      notifications: notifications.map(notification => ({
        id: String(notification.notification_id),
        type: notification.type,
        title: notification.title,
        message: notification.message,
        relatedType: notification.related_type,
        relatedId: notification.related_id
          ? String(notification.related_id)
          : null,
        isRead: Boolean(notification.is_read),
        createdAt: notification.created_at,
      })),
      unreadCount: Number(counts[0].unread_count) || 0,
    });
  } catch (error) {
    console.error("Notification load error:", error);
    response.status(500).json({ message: "Unable to load notifications." });
  }
});

router.delete("/read", requireAuth, async (request, response) => {
  try {
    const [result] = await pool.execute(
      `DELETE FROM notifications
       WHERE employee_id = ? AND is_read = 1`,
      [request.auth.employeeId]
    );
    response.json({ deletedCount: result.affectedRows });
  } catch (error) {
    console.error("Notification clear error:", error);
    response.status(500).json({ message: "Unable to clear read notifications." });
  }
});

router.patch("/read-all", requireAuth, async (request, response) => {
  try {
    const [result] = await pool.execute(
      `UPDATE notifications
       SET is_read = 1
       WHERE employee_id = ? AND is_read = 0`,
      [request.auth.employeeId]
    );
    response.json({ updatedCount: result.affectedRows });
  } catch (error) {
    console.error("Notification read-all error:", error);
    response.status(500).json({ message: "Unable to mark notifications as read." });
  }
});

router.patch("/:id/read", requireAuth, async (request, response) => {
  if (!/^\d+$/.test(request.params.id)) {
    return response.status(400).json({ message: "Invalid notification ID." });
  }

  try {
    const [result] = await pool.execute(
      `UPDATE notifications
       SET is_read = 1
       WHERE notification_id = ? AND employee_id = ?`,
      [request.params.id, request.auth.employeeId]
    );

    if (result.affectedRows === 0) {
      const [rows] = await pool.execute(
        `SELECT notification_id
         FROM notifications
         WHERE notification_id = ? AND employee_id = ?
         LIMIT 1`,
        [request.params.id, request.auth.employeeId]
      );
      if (rows.length === 0) {
        return response.status(404).json({ message: "Notification not found." });
      }
    }

    response.json({ isRead: true });
  } catch (error) {
    console.error("Notification read error:", error);
    response.status(500).json({ message: "Unable to mark notification as read." });
  }
});

export default router;
