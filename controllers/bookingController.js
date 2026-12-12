import { randomUUID } from "node:crypto";
import {
  all,
  transaction,
  requireThat,
  startTime,
  isUniqueError,
} from "../database/db.js";
import { show, seatPrice } from "./showController.js";

async function queryTickets(db, where = "", ...args) {
  const rows = await db.all(
    `SELECT b.id AS bookingId, b.booking_reference, b.user_id, b.show_id, b.total_amount,
            b.booking_status AS status, b.payment_status, s.cinema_name, s.screen,
            s.show_date, s.show_time, m.title, m.poster,
            (SELECT json_group_array(seat_number)
               FROM (SELECT bs.seat_number FROM booking_seats bs
                      WHERE bs.booking_id=b.id ORDER BY bs.id)) AS seatList
       FROM bookings b
       JOIN shows s ON s.id=b.show_id
       JOIN movies m ON m.id=s.movie_id
       ${where}
       ORDER BY b.id DESC`,
    ...args,
  );
  return rows.map(({ total_amount, seatList, ...b }) => ({
    ...b,
    totalAmount: total_amount / 100,
    currency: "INR",
    seats: JSON.parse(seatList),
  }));
}

export const tickets = (where = "", ...args) =>
  queryTickets({ all }, where, ...args);

export async function create(req, res) {
  const { showId, seats } = req.body;
  const ticket = await transaction(async (tx) => {
    const s = await show(showId, tx);
    requireThat(
      startTime(s) > Date.now(),
      400,
      "This show has already started.",
    );
    const total = seats.reduce((sum, n) => sum + seatPrice(s, n), 0);
    const id = (
      await tx.run(
        "INSERT INTO bookings(booking_reference,user_id,show_id,total_amount) VALUES(?,?,?,?)",
        "CB-" + randomUUID(),
        req.user.id,
        s.id,
        total,
      )
    ).lastInsertRowid;
    for (const n of seats) {
      try {
        await tx.run(
          "INSERT INTO booking_seats(booking_id,show_id,seat_number,seat_price) VALUES(?,?,?,?)",
          id,
          s.id,
          n,
          seatPrice(s, n),
        );
      } catch (err) {
        if (isUniqueError(err)) {
          requireThat(
            false,
            409,
            "A selected seat was just booked. Choose again.",
          );
        }
        throw err;
      }
    }
    return (await queryTickets(tx, "WHERE b.id=?", id))[0];
  });
  res.status(201).json({
    success: true,
    message: "Booking confirmed successfully",
    data: ticket,
  });
}

async function owned(req, db = { all }) {
  const ticket = (
    await queryTickets(
      db,
      "WHERE b.id=? AND b.user_id=?",
      req.params.id,
      req.user.id,
    )
  )[0];
  requireThat(ticket, 404, "Booking not found.");
  return ticket;
}

export const get = async (req, res) =>
  res.json({ success: true, data: await owned(req) });

export const list = async (req, res) =>
  res.json({
    success: true,
    data: await tickets("WHERE b.user_id=?", req.user.id),
  });

export async function cancel(req, res) {
  const updated = await transaction(async (tx) => {
    const b = await owned(req, tx);
    requireThat(
      b.status === "Confirmed" && startTime(b) > Date.now(),
      409,
      "Only upcoming confirmed bookings can be cancelled.",
    );
    await tx.run(
      "UPDATE bookings SET booking_status='Cancelled',payment_status='Voided' WHERE id=?",
      b.bookingId,
    );
    await tx.run(
      "UPDATE booking_seats SET active=0 WHERE booking_id=?",
      b.bookingId,
    );
    return owned(req, tx);
  });
  res.json({ success: true, data: updated });
}
