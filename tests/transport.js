import { IncomingMessage, ServerResponse } from "node:http";
import { Duplex } from "node:stream";
// Run real Express middleware and JSON parsing over an in-memory HTTP socket.
export function request(app, method, url, body, token) {
  return new Promise((resolve, reject) => {
    let bytes = [];
    const socket = new Duplex({
      read() {},
      write(chunk, encoding, done) {
        bytes.push(Buffer.from(chunk));
        done();
      },
    });
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: "localhost" };
    if (token) req.headers.authorization = "Bearer " + token;
    if (body !== undefined) {
      const data = JSON.stringify(body);
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = String(Buffer.byteLength(data));
      req.push(Buffer.from(data));
    }
    req.complete = true;
    req.push(null);
    const res = new ServerResponse(req);
    res.assignSocket(socket);
    res.once("error", reject);
    res.once("finish", () => {
      const raw = Buffer.concat(bytes).toString();
      resolve({
        status: res.statusCode,
        body: JSON.parse(raw.slice(raw.indexOf("\r\n\r\n") + 4)),
      });
    });
    app(req, res);
  });
}
