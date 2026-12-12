import test from "node:test";
import assert from "node:assert/strict";
import { request } from "./transport.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "cinebook-api-"));
process.env.TURSO_DATABASE_URL = "file:" + join(dir, "test.sqlite");
process.env.TURSO_AUTH_TOKEN = "";
process.env.DB_PATH = ":memory:";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "isolated-test-key-which-is-at-least-32-bytes";
const { app } = await import("../app.js");
const { seed } = await import("../database/seed.js");
const { one, run, close } = await import("../database/db.js");
test.after(async () => {
  await close();
  rmSync(dir, { recursive: true, force: true });
});
await seed();
const vars = {};
test("API workflow against Express and SQLite", async (t) => {
  async function check(name, method, path, status, body, token) {
    let data;
    await t.test(name, async () => {
      const res = await request(app, method, "/api" + path, body, token);
      assert.equal(res.status, status, res.body.message);
      data = res.body.data;
    });
    return data;
  }

  const guest = { name: "Festival Guest", email: "guest@example.com", password: "Guest@123" };
  await check("Health", "GET", "/health", 200);
  await check("Register", "POST", "/auth/register", 201, guest);
  await check("Duplicate registration", "POST", "/auth/register", 409, guest);
  await check("Invalid password", "POST", "/auth/login", 401, { ...guest, password: "incorrect" });
  const customer = await check("Customer login", "POST", "/auth/login", 200, guest);
  const admin = await check("Administrator login", "POST", "/auth/login", 200, {
    email: "admin@cinebook.com", password: "Admin@123",
  });
  vars.customerToken = customer.token;
  vars.adminToken = admin.token;
  await check("Profile", "GET", "/auth/profile", 200, undefined, customer.token);
  await check("Unsigned profile", "GET", "/auth/profile", 401);

  const film = {
    title: "Evening Screening", description: "An original festival drama.",
    genre: "Drama", language: "Hindi", duration: 100, rating: 8,
    cast: "Festival Ensemble", poster: "/art/film-1.jpg", backdrop: "/art/interstellar.jpg",
    release_date: "2020-01-01", status: "Now Showing",
  };
  await check("Customer cannot create a film", "POST", "/movies", 403, film, customer.token);
  const movie = await check("Create movie", "POST", "/movies", 201, film, admin.token);
  const moviePath = "/movies/" + movie.id;
  await check("Movie catalogue", "GET", "/movies", 200);
  await check("Read movie", "GET", moviePath, 200);
  await check("Update movie", "PUT", moviePath, 200, { ...film, title: "Festival Screening" }, admin.token);
  const show = {
    movie_id: movie.id, screen: 90,
    show_date: new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10),
    show_time: "10:00", regular_price: 150, premium_price: 250, recliner_price: 350,
  };
  const created = await check("Create show", "POST", "/shows", 201, show, admin.token);
  const showPath = "/shows/" + created.id;
  await check("Read show", "GET", showPath, 200);
  await check("Update show", "PUT", showPath, 200, { ...show, show_time: "11:00" }, admin.token);
  await check("Delete unbooked show", "DELETE", showPath, 200, undefined, admin.token);
  await t.test("Delete unscheduled movie", async () => {
    const res = await request(app, "DELETE", "/api" + moviePath, undefined, admin.token);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, "Movie deleted successfully.");
    assert.deepEqual(res.body.data, { id: movie.id, title: "Festival Screening" });
  });
  await t.test("Delete missing movie returns 404", async () => {
    const res = await request(app, "DELETE", "/api" + moviePath, undefined, admin.token);
    assert.equal(res.status, 404);
    assert.equal(res.body.message, "Movie not found.");
  });

  const shows = await check("List shows", "GET", "/shows", 200);
  const future = shows.find(s => Date.parse(s.show_date + "T" + s.show_time + ":00+05:30") > Date.now());
  assert.ok(future, "A future screening is required");
  vars.showId = future.id;
  const scheduled = await check("Read scheduled show", "GET", "/shows/" + future.id, 200);
  vars.movieId = scheduled.movie_id;
  await check("Movie schedule", "GET", "/shows/movie/" + vars.movieId, 200);
  const map = await check("Seat map", "GET", "/shows/" + future.id + "/seats", 200);
  const seats = map.seats.filter(s => s.available).slice(0, 2).map(s => s.number);
  assert.equal(seats.length, 2);
  const order = { showId: future.id, seats };
  const reserve = (name, status, body = order) =>
    check(name, "POST", "/bookings", status, body, customer.token);
  const cancel = (name, id) =>
    check(name, "PATCH", "/bookings/" + id + "/cancel", 200, undefined, customer.token);
  await reserve("Invalid seat", 400, { ...order, seats: ["E4"] });
  const ticket = await reserve("Reserve seats", 201);
  await reserve("Duplicate seat", 409);
  const history = await check("Booking history", "GET", "/bookings", 200, undefined, customer.token);
  assert.deepEqual(ticket.seats, seats);
  assert.deepEqual(history.find(b => b.bookingId === ticket.bookingId), ticket);
  const updated = await check("Reserved seat map", "GET", "/shows/" + future.id + "/seats", 200);
  for (const number of seats) {
    assert.equal(updated.seats.find(s => s.number === number).available, false);
  }
  await check("Digital ticket", "GET", "/bookings/" + ticket.bookingId, 200, undefined, customer.token);
  await cancel("Cancel ticket", ticket.bookingId);
  const rebooked = await reserve("Rebook released seats", 201);
  await cancel("Release reserved seats", rebooked.bookingId);
  for (const resource of ["dashboard", "users", "bookings"]) {
    await check("Admin " + resource, "GET", "/admin/" + resource, 200, undefined, admin.token);
  }
});
test("Competing customers, rollback, ownership, server price and history", async () => {
  const second = await request(app, "POST", "/api/auth/login", {
    email: "user@cinebook.com",
    password: "User@123",
  });
  const tokens = [vars.customerToken, second.body.data.token];
  const book = (seats, token) =>
    request(
      app,
      "POST",
      "/api/bookings",
      { showId: vars.showId, seats, totalAmount: 1, userId: 999 },
      token,
    );
  const results = await Promise.all(tokens.map((t) => book(["D10"], t)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const win = results.findIndex((r) => r.status === 201),
    ticket = results[win].body.data;
  assert.equal(ticket.totalAmount, 350);
  const countBookings = async () => (await one("SELECT COUNT(*) n FROM bookings")).n;
  const beforeConflict = await countBookings();
  assert.equal((await book(["B1", "D10"], tokens[1 - win])).status, 409);
  assert.equal(await countBookings(), beforeConflict);
  assert.equal(
    (
      await one(
        "SELECT count(*) n FROM booking_seats WHERE seat_number='B1' AND active=1",
      )
    ).n,
    0,
  );
  const url = "/api/bookings/" + ticket.bookingId;
  assert.equal(
    (await request(app, "GET", url, undefined, tokens[1 - win])).status,
    404,
  );
  assert.equal(
    (await request(app, "PATCH", url + "/cancel", undefined, tokens[1 - win]))
      .status,
    404,
  );
  assert.equal(
    (
      await request(
        app,
        "DELETE",
        "/api/shows/" + vars.showId,
        undefined,
        vars.adminToken,
      )
    ).status,
    409,
  );
  assert.equal(
    (await request(app, "GET", "/api/admin/dashboard", undefined, tokens[win]))
      .status,
    403,
  );
  assert.equal(
    (
      await request(
        app,
        "GET",
        "/api/admin/dashboard",
        undefined,
        vars.adminToken,
      )
    ).body.data.totalRevenue,
    350,
  );
  await run("UPDATE shows SET show_date='2001-01-01' WHERE id=?", vars.showId);
  assert.equal((await book(["A4"], tokens[win])).status, 400);
  assert.equal(
    (await request(app, "PATCH", url + "/cancel", undefined, tokens[win]))
      .status,
    409,
  );
});

test("Schedule intervals, input validation and token expiry", async () => {
  const { today } = await import("../database/db.js");
  const jwt = (await import("jsonwebtoken")).default;
  const call = (path, body) =>
    request(app, "POST", path, body, vars.adminToken);
  const date = today(10);
  const show = {
    movie_id: vars.movieId,
    screen: 88,
    show_date: date,
    show_time: "23:00",
    regular_price: 150,
    premium_price: 250,
    recliner_price: 350,
  };
  assert.equal((await call("/api/shows", show)).status, 201);
  assert.equal(
    (
      await call("/api/shows", {
        ...show,
        show_date: today(11),
        show_time: "00:10",
      })
    ).status,
    409,
  );
  assert.equal(
    (await call("/api/shows", { ...show, show_date: "2025-02-30" })).status,
    400,
  );
  assert.equal(
    (
      await call("/api/auth/register", {
        email: "staff@example.com",
        name: "Staff",
        password: "Test@1234",
        role: "admin",
      })
    ).status,
    400,
  );
  const expired = jwt.sign({}, process.env.JWT_SECRET, {
    subject: "1",
    expiresIn: -10,
  });
  assert.equal(
    (await request(app, "GET", "/api/auth/profile", undefined, expired)).status,
    401,
  );
  assert.equal((await request(app, "GET", "/api/missing")).status, 404);
  assert.equal(
    (
      await request(app, "GET", "/api/admin/users", undefined, vars.adminToken)
    ).body.data.some((u) => "password_hash" in u),
    false,
  );
});
