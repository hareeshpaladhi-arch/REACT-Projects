import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import process from "node:process";
import { fileURLToPath } from "node:url";
import authRoutes from "./routes/auth.js";
import approvalRoutes from "./routes/approvals.js";
import adminDashboardRoutes from "./routes/adminDashboard.js";
import dashboardRoutes from "./routes/dashboard.js";
import holidayCalendarRoutes from "./routes/holidayCalendar.js";
import leaveRoutes from "./routes/leaves.js";
import notificationRoutes from "./routes/notifications.js";
import timesheetRoutes from "./routes/timesheets.js";
import { pool } from "./db.js";

dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });

const app = express();
const port = Number(process.env.PORT || 5000);
const frontendUrl = new URL(
  process.env.FRONTEND_URL || "http://localhost:5173"
);
const frontendOrigins = [frontendUrl.origin];

if (["localhost", "127.0.0.1"].includes(frontendUrl.hostname)) {
  const loopbackAlias = new URL(frontendUrl);
  loopbackAlias.hostname =
    frontendUrl.hostname === "localhost" ? "127.0.0.1" : "localhost";
  frontendOrigins.push(loopbackAlias.origin);
}

app.use(cors({ origin: frontendOrigins }));
app.use(express.json());

app.get("/api/health", async (_request, response) => {
  try {
    await pool.query("SELECT 1");
    response.json({ status: "ok" });
  } catch (error) {
    console.error("Health check database error:", error);
    response.status(503).json({ status: "error", message: "Database unavailable" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/dashboard/admin", adminDashboardRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/holidays", holidayCalendarRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/timesheets", timesheetRoutes);

export default app;

if (process.env.VERCEL !== "1") {
  app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}
