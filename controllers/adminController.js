import { all, one } from "../database/db.js";
import { tickets } from "./bookingController.js";
export const users = (req, res) =>
  res.json({
    success: true,
    data: all(
      "SELECT id,name,email,role,created_at FROM users ORDER BY id DESC",
    ),
  });
export const bookings = (req, res) =>
  res.json({ success: true, data: tickets() });
export function dashboard(req, res) {
  const data = one(`
    SELECT (SELECT COUNT(*) FROM movies) AS totalMovies,
           (SELECT COUNT(*) FROM users) AS totalUsers,
           (SELECT COUNT(*) FROM shows
             WHERE show_date || ' ' || show_time > strftime('%Y-%m-%d %H:%M', 'now', '+330 minutes')) AS upcomingShows,
           COUNT(*) AS totalBookings,
           COALESCE(SUM(total_amount) FILTER (WHERE booking_status='Confirmed'), 0) / 100.0 AS totalRevenue,
           COUNT(*) FILTER (WHERE booking_status='Cancelled') AS cancelledBookings
      FROM bookings
  `);
  res.json({ success: true, data });
}
