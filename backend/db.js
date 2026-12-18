import dotenv from "dotenv";
import process from "node:process";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });

const isProduction = process.env.NODE_ENV === "production";
const databaseHost = process.env.DB_HOST || (isProduction ? "" : "localhost");
const requiredProductionVariables = [
  "DB_HOST",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
];
const missingProductionVariables = requiredProductionVariables.filter(
  name => !process.env[name]
);

if (isProduction && missingProductionVariables.length > 0) {
  throw new Error(
    `Missing production database configuration: ${missingProductionVariables.join(", ")}`
  );
}

export const pool = mysql.createPool({
  host: databaseHost,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "worksync",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});
