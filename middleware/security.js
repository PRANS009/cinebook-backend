import jwt from "jsonwebtoken";
import { secret } from "../config/env.js";
import {
  one,
  requireThat,
  isForeignKeyError,
  isUniqueError,
} from "../database/db.js";

export async function authenticate(req, res, next) {
  try {
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization || "")?.[1];
    const { sub } = jwt.verify(token, secret, { algorithms: ["HS256"] });
    req.user = await one("SELECT id,name,email,role FROM users WHERE id=?", sub);
    if (!req.user) throw Error();
    next();
  } catch {
    res.status(401).json({ success: false, message: "Please sign in again." });
  }
}

export const role = (allowed) => (req, res, next) => {
  requireThat(
    req.user.role === allowed,
    403,
    "This action requires a " + allowed + " account.",
  );
  next();
};

export function logger(req, res, next) {
  const path = req.path;
  res.on("finish", () =>
    console.info(new Date().toISOString(), req.method, path, res.statusCode),
  );
  next();
}

export function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message;
  if (isForeignKeyError(err)) {
    status = 409;
    message = "This record has related shows or tickets.";
  }
  if (isUniqueError(err)) {
    status = 409;
    message = "This value is already reserved or registered.";
  }
  if (status === 500) {
    console.error("Request failed", {
      method: req.method,
      route: req.route?.path,
      error: err.name,
      code: err.code,
      ...(Number.isInteger(err.statementIndex) && { statementIndex: err.statementIndex }),
    });
    message = "An internal error occurred.";
  }
  res.status(status).json({ success: false, message });
}
