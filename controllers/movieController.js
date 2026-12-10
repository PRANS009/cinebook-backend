import { one, all, run, requireThat, transaction } from "../database/db.js";
import { movieFields } from "../middleware/validation.js";

export async function movie(id, db = { one }) {
  const m = await db.one("SELECT * FROM movies WHERE id=?", id);
  requireThat(m, 404, "Movie not found.");
  return m;
}

export const list = async (req, res) =>
  res.json({
    success: true,
    data: await all("SELECT * FROM movies ORDER BY id"),
  });

export const get = async (req, res) =>
  res.json({ success: true, data: await movie(req.params.id) });

export async function save(req, res) {
  const id = req.params.id;
  const data = await transaction(async (tx) => {
    const values = movieFields.map((k) => req.body[k]);
    if (!id) {
      const inserted = await tx.run(
        "INSERT INTO movies(" +
          movieFields.join(",") +
          ") VALUES(" +
          values.map(() => "?").join(",") +
          ")",
        ...values,
      );
      return movie(inserted.lastInsertRowid, tx);
    }
    const old = await movie(id, tx);
    if (await tx.one("SELECT id FROM shows WHERE movie_id=? LIMIT 1", id)) {
      requireThat(
        old.duration === req.body.duration &&
          old.status === req.body.status &&
          old.release_date === req.body.release_date,
        409,
        "Remove scheduled shows before changing duration, release date or status.",
      );
    }
    if (
      await tx.one(
        "SELECT b.id FROM bookings b JOIN shows s ON s.id=b.show_id WHERE s.movie_id=? LIMIT 1",
        id,
      )
    ) {
      requireThat(
        old.title === req.body.title,
        409,
        "Existing tickets use this movie title.",
      );
    }
    await tx.run(
      "UPDATE movies SET " +
        movieFields.map((k) => k + "=?").join(",") +
        " WHERE id=?",
      ...values,
      id,
    );
    return movie(id, tx);
  });
  res.status(id ? 200 : 201).json({ success: true, data });
}

export async function remove(req, res) {
  const deleted = await one(
    "DELETE FROM movies WHERE id=? RETURNING id, title",
    req.params.id,
  );
  requireThat(deleted, 404, "Movie not found.");
  res.json({
    success: true,
    message: "Movie deleted successfully.",
    data: deleted,
  });
}
