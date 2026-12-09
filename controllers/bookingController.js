import { randomUUID } from "node:crypto";
import {
  all,
  run,
  transaction,
  requireThat,
  startTime,
} from "../database/db.js";
import { show, seatPrice } from "./showController.js";
export function tickets(where = "", ...args) {
  const rows = all(
    `SELECT b.id AS bookingId, b.booking_reference, b.user_id, b.show_id, b.total_amount,
            b.booking_status AS status, b.payment_status, s.cinema_name, s.screen,
            s.show_date, s.show_time, m.title, m.poster,
            json_group_array(bs.seat_number ORDER BY bs.id) FILTER (WHERE bs.id IS NOT NULL) AS seatList
       FROM bookings b
       JOIN shows s ON s.id=b.show_id
       JOIN movies m ON m.id=s.movie_id
       LEFT JOIN booking_seats bs ON bs.booking_id=b.id
       ${where}
       GROUP BY b.id ORDER BY b.id DESC`,
    ...args,
  );
  return rows.map(({ total_amount, seatList, ...b }) => ({
    ...b,
    totalAmount: total_amount / 100,
    currency: "INR",
    seats: JSON.parse(seatList),
  }));
}
export function create(req, res) {
  const { showId, seats } = req.body;
  const ticket = transaction(() => {
    const s = show(showId);
    requireThat(
      startTime(s) > Date.now(),
      400,
      "This show has already started.",
    );
    const total = seats.reduce((sum, n) => sum + seatPrice(s, n), 0);
    const id = run(
      "INSERT INTO bookings(booking_reference,user_id,show_id,total_amount) VALUES(?,?,?,?)",
      "CB-" + randomUUID(),
      req.user.id,
      s.id,
      total,
    ).lastInsertRowid;
    for (const n of seats) {
      try {
        run(
          "INSERT INTO booking_seats(booking_id,show_id,seat_number,seat_price) VALUES(?,?,?,?)",
          id,
          s.id,
          n,
          seatPrice(s, n),
        );
      } catch (err) {
        if (err.errcode === 2067)
          requireThat(
            false,
            409,
            "A selected seat was just booked. Choose again.",
          );
        throw err;
      }
    }
    return tickets("WHERE b.id=?", id)[0];
  });
  res.status(201).json({
    success: true,
    message: "Booking confirmed successfully",
    data: ticket,
  });
}
function owned(req) {
  const ticket = tickets(
    "WHERE b.id=? AND b.user_id=?",
    req.params.id,
    req.user.id,
  )[0];
  requireThat(ticket, 404, "Booking not found.");
  return ticket;
}
export const get = (req, res) => res.json({ success: true, data: owned(req) });
export const list = (req, res) =>
  res.json({ success: true, data: tickets("WHERE b.user_id=?", req.user.id) });
export function cancel(req, res) {
  transaction(() => {
    const b = owned(req);
    requireThat(
      b.status === "Confirmed" && startTime(b) > Date.now(),
      409,
      "Only upcoming confirmed bookings can be cancelled.",
    );
    run(
      "UPDATE bookings SET booking_status='Cancelled',payment_status='Voided' WHERE id=?",
      b.bookingId,
    );
    run("UPDATE booking_seats SET active=0 WHERE booking_id=?", b.bookingId);
  });
  res.json({ success: true, data: owned(req) });
}
