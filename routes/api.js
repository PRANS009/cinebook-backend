import { Router } from "express";
import * as auth from "../controllers/authController.js";
import * as movies from "../controllers/movieController.js";
import * as shows from "../controllers/showController.js";
import * as bookings from "../controllers/bookingController.js";
import * as admin from "../controllers/adminController.js";
import { authenticate, role } from "../middleware/security.js";
import { validate } from "../middleware/validation.js";
import { one } from "../database/db.js";

export const api = Router();
const staff = [authenticate, role("admin")],
  customer = [authenticate, role("customer")];

api.get("/health", async (req, res) =>
  res.json({
    success: true,
    data: { database: (await one("SELECT 1 AS ok")).ok },
  }),
);

api.post("/auth/register", validate("register"), auth.register);
api.post("/auth/login", validate("login"), auth.login);
api.get("/auth/profile", authenticate, (req, res) =>
  res.json({ success: true, data: req.user }),
);

api.get("/shows/movie/:movieId", shows.list);
api.get("/shows/:id/seats", shows.seats);

for (const [path, controller, kind] of [
  ["/movies", movies, "movie"],
  ["/shows", shows, "show"],
]) {
  api.get(path, controller.list);
  api.get(path + "/:id", controller.get);
  api.post(path, ...staff, validate(kind), controller.save);
  api.put(path + "/:id", ...staff, validate(kind), controller.save);
  api.delete(path + "/:id", ...staff, controller.remove);
}

api.post("/bookings", ...customer, validate("booking"), bookings.create);
api.get("/bookings", ...customer, bookings.list);
api.get("/bookings/:id", ...customer, bookings.get);
api.patch("/bookings/:id/cancel", ...customer, bookings.cancel);

for (const section of ["dashboard", "users", "bookings"]) {
  api.get("/admin/" + section, ...staff, admin[section]);
}
