import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { Buffer } from "node:buffer";
import process from "node:process";
import { fileURLToPath } from "node:url";
import authRoutes from "./routes/auth.js";
import approvalRoutes from "./routes/approvals.js";
import adminDashboardRoutes from "./routes/adminDashboard.js";
import dashboardRoutes from "./routes/dashboard.js";
import holidayCalendarRoutes from "./routes/holidayCalendar.js";
import leaveRoutes from "./routes/leaves.js";
import leavePolicyRoutes from "./routes/leavePolicies.js";
import notificationRoutes from "./routes/notifications.js";
import sessionRoutes from "./routes/sessions.js";
import timesheetRoutes from "./routes/timesheets.js";
import { pool } from "./db.js";

dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });

const app = express();
const port = Number(process.env.PORT || 5000);
const isProduction = process.env.NODE_ENV === "production";
const jwtSecretBytes = Buffer.byteLength(process.env.JWT_SECRET || "");

if (jwtSecretBytes === 0) {
  throw new Error("JWT_SECRET must be configured.");
}
if (isProduction && jwtSecretBytes < 32) {
  throw new Error("JWT_SECRET must be at least 32 bytes in production.");
}
if (!isProduction && jwtSecretBytes < 32) {
  console.warn("JWT_SECRET should be at least 32 bytes, even in development.");
}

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

if (process.env.VERCEL === "1") {
  app.set("trust proxy", 1);
}

app.use(
  helmet({
    contentSecurityPolicy: false,
    strictTransportSecurity: isProduction
      ? { maxAge: 31_536_000 }
      : false,
  })
);
app.use(cors({ origin: frontendOrigins }));
app.use(express.json({ limit: "2mb" }));
app.use("/api", (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});

const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_request, response) =>
    response.status(429).json({ message: "Too many requests. Try again later." }),
});
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_request, response) =>
    response.status(429).json({
      message: "Too many sign-in attempts. Try again later.",
    }),
});
const passwordRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_request, response) =>
    response.status(429).json({
      message: "Too many password attempts. Try again later.",
    }),
});

app.use("/api", apiRateLimit);
app.use("/api/auth/login", loginRateLimit);
app.use("/api/auth/update-password", passwordRateLimit);
app.use("/api/auth/change-password", passwordRateLimit);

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
app.use("/api/leave-policies", leavePolicyRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/timesheets", timesheetRoutes);

export default app;

if (process.env.VERCEL !== "1") {
  app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}
