import { one, all, run, requireThat, transaction } from "../database/db.js";
import { movieFields } from "../middleware/validation.js";
export function movie(id) {
  const m = one("SELECT * FROM movies WHERE id=?", id);
  requireThat(m, 404, "Movie not found.");
  return m;
}
export const list = (req, res) =>
  res.json({ success: true, data: all("SELECT * FROM movies ORDER BY id") });
export const get = (req, res) =>
  res.json({ success: true, data: movie(req.params.id) });
export function save(req, res) {
  const id = req.params.id;
  const data = transaction(() => {
    const values = movieFields.map((k) => req.body[k]);
    if (!id)
      return movie(
        run(
          "INSERT INTO movies(" +
            movieFields.join(",") +
            ") VALUES(" +
            values.map(() => "?").join(",") +
            ")",
          ...values,
        ).lastInsertRowid,
      );
    const old = movie(id);
    if (one("SELECT id FROM shows WHERE movie_id=? LIMIT 1", id)) {
      requireThat(
        old.duration === req.body.duration &&
          old.status === req.body.status &&
          old.release_date === req.body.release_date,
        409,
        "Remove scheduled shows before changing duration, release date or status.",
      );
    }
    if (
      one(
        "SELECT b.id FROM bookings b JOIN shows s ON s.id=b.show_id WHERE s.movie_id=? LIMIT 1",
        id,
      )
    )
      requireThat(
        old.title === req.body.title,
        409,
        "Existing tickets use this movie title.",
      );
    run(
      "UPDATE movies SET " +
        movieFields.map((k) => k + "=?").join(",") +
        " WHERE id=?",
      ...values,
      id,
    );
    return movie(id);
  });
  res.status(id ? 200 : 201).json({ success: true, data });
}
export function remove(req, res) {
  movie(req.params.id);
  run("DELETE FROM movies WHERE id=?", req.params.id);
  res.json({ success: true, data: null });
}
