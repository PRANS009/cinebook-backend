PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS movies (
 id INTEGER PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, genre TEXT NOT NULL,
 language TEXT NOT NULL, duration INTEGER NOT NULL CHECK(duration BETWEEN 1 AND 480), rating REAL NOT NULL CHECK(rating BETWEEN 0 AND 10),
 cast TEXT NOT NULL, poster TEXT NOT NULL, backdrop TEXT NOT NULL, release_date TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('Now Showing','Upcoming')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS shows (
 id INTEGER PRIMARY KEY, movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE RESTRICT,
 cinema_name TEXT NOT NULL, screen INTEGER NOT NULL DEFAULT 1, show_date TEXT NOT NULL, show_time TEXT NOT NULL,
 regular_price INTEGER NOT NULL, premium_price INTEGER NOT NULL, recliner_price INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bookings (
 id INTEGER PRIMARY KEY, booking_reference TEXT UNIQUE NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id),
 show_id INTEGER NOT NULL REFERENCES shows(id), total_amount INTEGER NOT NULL, booking_status TEXT NOT NULL DEFAULT 'Confirmed',
 payment_status TEXT NOT NULL DEFAULT 'Simulated', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(id,show_id)
);
CREATE TABLE IF NOT EXISTS booking_seats (
 id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL, show_id INTEGER NOT NULL REFERENCES shows(id),
 seat_number TEXT NOT NULL, seat_price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),
 FOREIGN KEY(booking_id,show_id) REFERENCES bookings(id,show_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS active_reservation ON booking_seats(show_id,seat_number) WHERE active=1;
CREATE TABLE IF NOT EXISTS app_meta (
 key TEXT PRIMARY KEY, value TEXT NOT NULL
);

