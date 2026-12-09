import express from "express";
import cors from "cors";
import { api } from "./routes/api.js";
import { origins } from "./config/env.js";
import { logger, errorHandler } from "./middleware/security.js";
export const app = express();
app.disable("x-powered-by");
app.use(logger, cors({ origin: origins }), express.json({ limit: "64kb" }));
app.use("/api", api);
app.use((req, res) =>
  res.status(404).json({ success: false, message: "Route not found." }),
);
app.use(errorHandler);
