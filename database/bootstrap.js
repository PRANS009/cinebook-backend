import { exec, one } from "./db.js";
import { seed } from "./seed.js";
import { production } from "../config/env.js";

// Seed a fresh deployment once; preserve users, shows, and bookings on restarts.
if (!(await one("PRAGMA user_version")).user_version) {
  if (
    production &&
    (await one(
      "SELECT id FROM users WHERE role='admin' AND email='admin@cinebook.com'",
    ))
  ) {
    throw Error("Use a fresh production database without local demo accounts.");
  }
  await seed();
  await exec("PRAGMA user_version=1");
}
