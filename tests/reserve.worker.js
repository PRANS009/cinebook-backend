import { parentPort, workerData } from "node:worker_threads";
import { app } from "../app.js";
import { request } from "./transport.js";
parentPort.once("message", async () => {
  const r = await request(
    app,
    "POST",
    "/api/bookings",
    { showId: workerData.showId, seats: ["D8"] },
    workerData.token,
  );
  parentPort.postMessage(r.status);
});
parentPort.postMessage("ready");
