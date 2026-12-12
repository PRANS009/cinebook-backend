import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { request } from "./transport.js";
test("Independent SQLite connections contest one recliner", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cinebook-race-"));
  process.env.TURSO_DATABASE_URL = "";
  process.env.TURSO_AUTH_TOKEN = "";
  process.env.DB_PATH = join(dir, "race.sqlite");
  process.env.JWT_SECRET = "random-test-fixture-for-parallel-requests";
  process.env.NODE_ENV = "test";
  const { close, one } = await import("../database/db.js");
  const { seed } = await import("../database/seed.js");
  const { app } = await import("../app.js");
  try {
    await seed();
    await request(app, "POST", "/api/auth/register", {
      name: "Second customer",
      email: "second@example.com",
      password: "Second@123",
    });
    const logins = await Promise.all(
      [
        ["user@cinebook.com", "User@123"],
        ["second@example.com", "Second@123"],
      ].map(([email, password]) =>
        request(app, "POST", "/api/auth/login", { email, password }),
      ),
    );
    const showId = (await one("SELECT max(id) id FROM shows")).id;
    const workers = logins.map(
      (r) =>
        new Worker(new URL("./reserve.worker.js", import.meta.url), {
          workerData: { showId, token: r.body.data.token },
        }),
    );
    try {
      await Promise.all(workers.map((w) => once(w, "message")));
      const responses = workers.map((w) => once(w, "message"));
      workers.forEach((w) => w.postMessage("book"));
      const statuses = (await Promise.all(responses)).flat().sort();
      assert.deepEqual(statuses, [201, 409]);
      assert.equal((await one("SELECT COUNT(*) n FROM bookings")).n, 1);
      assert.equal(
        (await one("SELECT COUNT(*) n FROM booking_seats WHERE active=1")).n,
        1,
      );
    } finally {
      await Promise.all(workers.map((w) => w.terminate()));
    }
  } finally {
    await close();
    rmSync(dir, { recursive: true, force: true });
  }
});
