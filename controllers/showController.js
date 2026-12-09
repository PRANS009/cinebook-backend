import {
  all,
  one,
  run,
  requireThat,
  transaction,
  startTime,
} from "../database/db.js";
import { movie } from "./movieController.js";

const select =
  "SELECT s.*,m.title,m.duration,m.poster FROM shows s JOIN movies m ON m.id=s.movie_id";

export async function show(id, db = { one }) {
  const s = await db.one(select + " WHERE s.id=?", id);
  requireThat(s, 404, "Show not found.");
  return s;
}

const display = (s) => ({
  ...s,
  regular_price: s.regular_price / 100,
  premium_price: s.premium_price / 100,
  recliner_price: s.recliner_price / 100,
});

export async function list(req, res) {
  const id = req.params.movieId;
  if (id) await movie(id);
  const shows = id
    ? await all(select + " WHERE s.movie_id=? ORDER BY show_date,show_time", id)
    : await all(select + " ORDER BY show_date,show_time");
  res.json({ success: true, data: shows.map(display) });
}

export const get = async (req, res) =>
  res.json({ success: true, data: display(await show(req.params.id)) });

export async function writeShow(b, id = null, db = { one, all, run }) {
  const m = await movie(b.movie_id, db),
    start = startTime(b),
    screen = b.screen ?? 1;
  requireThat(
    start > Date.now() &&
      b.show_date >= m.release_date &&
      m.status === "Now Showing",
    400,
    "Choose a future show for a released movie.",
  );
  if (id) {
    await show(id, db);
    requireThat(
      !(await db.one("SELECT id FROM bookings WHERE show_id=? LIMIT 1", id)),
      409,
      "Tickets already exist for this show.",
    );
  }
  const existingOnScreen = await db.all(
    select + " WHERE s.screen=? AND s.id<>?",
    screen,
    id || 0,
  );
  const overlap = existingOnScreen.some(
    (s) =>
      start < startTime(s) + s.duration * 60000 &&
      startTime(s) < start + m.duration * 60000,
  );
  requireThat(
    !overlap,
    409,
    "Another film is scheduled on this screen at this time.",
  );
  const values = [
    b.movie_id,
    screen,
    b.show_date,
    b.show_time,
    ...["regular_price", "premium_price", "recliner_price"].map((k) =>
      Math.round(b[k] * 100),
    ),
  ];
  if (id) {
    await db.run(
      "UPDATE shows SET movie_id=?,screen=?,show_date=?,show_time=?,regular_price=?,premium_price=?,recliner_price=? WHERE id=?",
      ...values,
      id,
    );
  } else {
    id = (
      await db.run(
        "INSERT INTO shows(movie_id,screen,show_date,show_time,regular_price,premium_price,recliner_price,cinema_name) VALUES(?,?,?,?,?,?,?,'CineBook Cinemas')",
        ...values,
      )
    ).lastInsertRowid;
  }
  return display(await show(id, db));
}

export async function save(req, res) {
  const s = await transaction((tx) => writeShow(req.body, req.params.id, tx));
  res.status(req.params.id ? 200 : 201).json({ success: true, data: s });
}

export async function remove(req, res) {
  await show(req.params.id);
  await run("DELETE FROM shows WHERE id=?", req.params.id);
  res.json({ success: true, data: null });
}

export function seatPrice(show, number) {
  return number[0] === "D"
    ? show.recliner_price
    : number[0] === "C"
      ? show.premium_price
      : show.regular_price;
}

export async function seats(req, res) {
  const s = await show(req.params.id);
  const occupied = new Set(
    (
      await all(
        "SELECT seat_number FROM booking_seats WHERE show_id=? AND active=1",
        s.id,
      )
    ).map((x) => x.seat_number),
  );
  const seatList = [..."ABCD"].flatMap((row) =>
    Array.from({ length: 10 }, (_, i) => {
      const number = row + (i + 1);
      return {
        number,
        price: seatPrice(s, number) / 100,
        available: !occupied.has(number) && startTime(s) > Date.now(),
      };
    }),
  );
  res.json({ success: true, data: { show: display(s), seats: seatList } });
}
