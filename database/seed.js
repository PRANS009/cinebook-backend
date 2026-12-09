import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import bcrypt from "../config/bcrypt.js";
import {
  one,
  run,
  transaction,
  today,
  startTime,
  requireThat,
} from "./db.js";
import { production } from "../config/env.js";
import { writeShow } from "../controllers/showController.js";

export async function seed() {
  const people = production
    ? [
        [
          process.env.ADMIN_EMAIL,
          process.env.ADMIN_PASSWORD,
          "Administrator",
          "admin",
        ],
      ]
    : [
        ["admin@cinebook.com", "Admin@123", "Cinema Manager", "admin"],
        ["user@cinebook.com", "User@123", "Cinema Guest", "customer"],
      ];
  for (let [email, password, name, role] of people) {
    if (production) {
      email = typeof email === "string" ? email.trim() : "";
      requireThat(email.length > 0, 400, "Production ADMIN_EMAIL is missing.");
      requireThat(
        email.includes("@"),
        400,
        "Production ADMIN_EMAIL must be a valid email address.",
      );
      requireThat(
        !["admin@cinebook.com", "user@cinebook.com"].includes(
          email.toLowerCase(),
        ),
        400,
        "Production ADMIN_EMAIL cannot use local demo accounts (admin@cinebook.com or user@cinebook.com).",
      );
      requireThat(
        typeof password === "string" && password.length > 0,
        400,
        "Production ADMIN_PASSWORD is missing.",
      );
      requireThat(
        password.length >= 16,
        400,
        "Production ADMIN_PASSWORD must be at least 16 characters long.",
      );
    }
    const existing = await one("SELECT role FROM users WHERE email=?", email);
    if (existing) {
      requireThat(
        existing.role === role,
        409,
        "Seed account email already belongs to a different role.",
      );
      continue;
    }
    await run(
      "INSERT INTO users(email,password_hash,name,role) VALUES(?,?,?,?)",
      email,
      await bcrypt.hash(password, 10),
      name,
      role,
    );
  }
  await transaction(async (tx) => {
    if (!(await tx.one("SELECT id FROM movies LIMIT 1"))) {
      const catalog = JSON.parse(
        readFileSync(new URL("./catalog.json", import.meta.url)),
      );
      for (let i = 0; i < catalog.length; i++) {
        const [title, genre, language, duration, rating, cast, date, description] =
          catalog[i];
        const poster = "/art/film-" + (i + 1) + ".jpg";
        await tx.run(
          "INSERT INTO movies(title,genre,language,duration,rating,cast,release_date,description,poster,backdrop,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
          title,
          genre,
          language,
          duration,
          rating,
          cast,
          date,
          description,
          poster,
          i === 0 ? "/art/interstellar.jpg" : poster,
          i >= 8 ? "Upcoming" : "Now Showing",
        );
      }
    }
    const films = await tx.all(
      "SELECT * FROM movies WHERE status='Now Showing' ORDER BY id",
    );
    if (!films.length) return;
    for (let day = 0; day < 7; day++) {
      const date = today(day);
      for (let i = 0; i < films.length; i++) {
        const film = films[i],
          screen = 1 + Math.floor(i / 4),
          time = ["09:00", "12:30", "16:00", "19:30"][i % 4];
        const b = {
          movie_id: film.id,
          screen,
          show_date: date,
          show_time: time,
          regular_price: 150,
          premium_price: 250,
          recliner_price: 350,
        };
        if (
          startTime(b) <= Date.now() ||
          film.release_date > date ||
          screen > 100
        ) {
          continue;
        }
        try {
          await writeShow(b, null, tx);
        } catch (e) {
          if (e.status !== 409) throw e;
        }
      }
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await seed();
  console.log("CineBook database ready.");
}
