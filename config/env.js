import "dotenv/config";
import { resolve } from "node:path";

export const production = process.env.NODE_ENV === "production";
export const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  throw Error("Set JWT_SECRET to at least 32 random characters in .env");
}

export const tursoUrl = (process.env.TURSO_DATABASE_URL || "").trim();
export const tursoToken = (process.env.TURSO_AUTH_TOKEN || "").trim();
const isLocalLibsql = /^(file:|:memory:)/i.test(tursoUrl);

if (production && (!tursoUrl || !tursoToken)) {
  throw Error(
    "Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in production environment variables.",
  );
}
if (tursoUrl && !isLocalLibsql && !tursoToken) {
  throw Error("Set TURSO_AUTH_TOKEN for remote TURSO_DATABASE_URL.");
}

export const dbPath = process.env.DB_PATH || resolve("data/cinebook.sqlite");
export const origins = (
  process.env.FRONTEND_ORIGINS ||
  (production ? "" : "http://localhost:5173,http://127.0.0.1:5173")
)
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);
