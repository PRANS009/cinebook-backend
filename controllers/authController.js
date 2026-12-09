import bcrypt from "../config/bcrypt.js";
import jwt from "jsonwebtoken";
import { one, run, requireThat } from "../database/db.js";
import { secret } from "../config/env.js";

export async function register(req, res) {
  const { name, email, password } = req.body;
  const hash = await bcrypt.hash(password, 10);
  const result = await run(
    "INSERT INTO users(name,email,password_hash) VALUES(?,?,?)",
    name.trim(),
    email.trim().toLowerCase(),
    hash,
  );
  res.status(201).json({ success: true, data: { id: result.lastInsertRowid } });
}

export async function login(req, res) {
  const user = await one(
    "SELECT * FROM users WHERE email=?",
    req.body.email.trim(),
  );
  requireThat(
    user && (await bcrypt.compare(req.body.password, user.password_hash)),
    401,
    "Incorrect email or password.",
  );
  delete user.password_hash;
  const token = jwt.sign({}, secret, {
    subject: String(user.id),
    expiresIn: "2h",
    algorithm: "HS256",
  });
  res.json({ success: true, data: { user, token } });
}
