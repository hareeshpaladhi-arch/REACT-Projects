export async function createNotifications(connection, employeeIds, notification) {
  const recipients = [...new Set(employeeIds.filter(Boolean))];
  if (recipients.length === 0) return;

  const placeholders = recipients.map(() => "(?, ?, ?, ?, ?, ?)").join(", ");
  const values = recipients.flatMap(employeeId => [
    employeeId,
    notification.type,
    notification.title,
    notification.message,
    notification.relatedType || null,
    notification.relatedId || null,
  ]);

  await connection.execute(
    `INSERT INTO notifications
       (employee_id, type, title, message, related_type, related_id)
     VALUES ${placeholders}`,
    values
  );
}
