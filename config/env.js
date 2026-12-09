import "dotenv/config";
import { resolve } from "node:path";

export const production = process.env.NODE_ENV === "production";
export const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw Error(
    "Set JWT_SECRET to at least 32 random characters in .env",
  );

export const dbPath = process.env.DB_PATH || resolve("data/cinebook.sqlite");
export const origins = (
  process.env.FRONTEND_ORIGINS ||
  (production ? "" : "http://localhost:5173,http://127.0.0.1:5173")
)
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);
