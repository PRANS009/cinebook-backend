import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (!existsSync(".env")) {
  const contents = readFileSync(".env.example", "utf8").replace(
    /^JWT_SECRET=$/m,
    "JWT_SECRET=" + randomBytes(32).toString("hex"),
  );
  writeFileSync(".env", contents, { flag: "wx", mode: 0o600 });
}
console.log("Local environment ready.");
