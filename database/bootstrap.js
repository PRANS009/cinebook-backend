import { one, run } from "./db.js";
import { seed } from "./seed.js";
import { production } from "../config/env.js";

// Seed a fresh deployment once; preserve users, shows, and bookings on restarts.
const seeded = await one("SELECT value FROM app_meta WHERE key='seeded'");
if (!seeded) {
  if (
    production &&
    (await one(
      "SELECT id FROM users WHERE role='admin' AND email='admin@cinebook.com'",
    ))
  ) {
    throw Error("Use a fresh production database without local demo accounts.");
  }
  await seed();
  await run("INSERT OR REPLACE INTO app_meta(key, value) VALUES('seeded', '1')");
}
