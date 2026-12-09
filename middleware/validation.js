import { requireThat } from "../database/db.js";
const check = (ok, message) => requireThat(ok, 400, message);
const text = (s, max = 300) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= max;
const date = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export const movieFields = [
  "title",
  "description",
  "genre",
  "language",
  "duration",
  "rating",
  "cast",
  "poster",
  "backdrop",
  "release_date",
  "status",
];
const validators = {
  login(b) {
    check(
      text(b.email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()),
      "Enter a valid email.",
    );
    check(text(b.password, 200), "Enter a password.");
  },
  register(b) {
    validators.login(b);
    check(text(b.name, 80), "Enter your full name.");
    check(
      b.password.length >= 8 && Buffer.byteLength(b.password) <= 72,
      "Use at least 8 characters and at most 72 bytes.",
    );
    check(!b.role || b.role === "customer", "Registration is for customers.");
  },
  movie(b) {
    for (const key of ["title", "description", "genre", "language", "cast"])
      check(text(b[key], 2000), "Enter " + key + ".");
    for (const key of ["poster", "backdrop"])
      check(
        text(b[key], 2000) && /^(https:\/\/|\/art\/)/.test(b[key]),
        "Use an HTTPS image or local /art/ file.",
      );
    check(
      integer(b.duration, 1, 480) &&
        Number.isFinite(b.rating) &&
        b.rating >= 0 &&
        b.rating <= 10,
      "Check duration and rating.",
    );
    check(
      date(b.release_date) && ["Now Showing", "Upcoming"].includes(b.status),
      "Check release date and status.",
    );
  },
  show(b) {
    check(
      integer(b.movie_id, 1, 2147483647) && integer(b.screen ?? 1, 1, 100),
      "Select a movie and screen.",
    );
    check(
      date(b.show_date) &&
        typeof b.show_time === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(b.show_time),
      "Use a valid date and 24-hour time.",
    );
    for (const k of ["regular_price", "premium_price", "recliner_price"])
      check(
        Number.isFinite(b[k]) &&
          b[k] >= 0.01 &&
          b[k] <= 100000 &&
          Math.abs(b[k] * 100 - Math.round(b[k] * 100)) < 0.00001,
        "Enter a positive price with up to two decimals.",
      );
  },
  booking(b) {
    check(integer(b.showId, 1, 2147483647), "Select a show.");
    check(
      Array.isArray(b.seats) &&
        b.seats.length >= 1 &&
        b.seats.length <= 6 &&
        new Set(b.seats).size === b.seats.length &&
        b.seats.every(
          (s) => typeof s === "string" && /^[A-D](10|[1-9])$/.test(s),
        ),
      "Choose 1–6 different seats from A1 to D10.",
    );
  },
};
export const validate = (type) => (req, res, next) => {
  check(req.body && typeof req.body === "object", "JSON body required.");
  validators[type](req.body);
  next();
};
