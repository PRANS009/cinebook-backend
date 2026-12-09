import { app } from "./app.js";

if (process.env.NODE_ENV === "production") {
  await import("./database/bootstrap.js");
}

const port = Number(process.env.PORT || 5001);
app.listen(port, (error) => {
  if (error) {
    console.error("Cannot listen on port", port, error.code);
    process.exitCode = 1;
  } else console.log("CineBook API listening on port " + port);
});
