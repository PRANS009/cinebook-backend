import { db, one } from "./db.js";
import { seed } from "./seed.js";
import { production } from "../config/env.js";
// The persistent disk is available at runtime. Seed a new deployment once.
if (!one("PRAGMA user_version").user_version) {
  if (
    production &&
    one(
      "SELECT id FROM users WHERE role='admin' AND email='admin@cinebook.com'",
    )
  ) {
    throw Error("Use a fresh production database without local demo accounts.");
  }
  await seed();
  db.exec("PRAGMA user_version=1");
}
