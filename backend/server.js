import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import process from "node:process";
import { fileURLToPath } from "node:url";
import authRoutes from "./routes/auth.js";
import approvalRoutes from "./routes/approvals.js";
import dashboardRoutes from "./routes/dashboard.js";
import leaveRoutes from "./routes/leaves.js";
import timesheetRoutes from "./routes/timesheets.js";
import { pool } from "./db.js";

dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });

const app = express();
const port = Number(process.env.PORT || 5000);

app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173" }));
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
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/timesheets", timesheetRoutes);

export default app;

if (process.env.VERCEL !== "1") {
  app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}
