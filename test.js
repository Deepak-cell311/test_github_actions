require("dotenv").config({ quiet: true });
const express = require("express");
const app = express();
const PORT = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  console.error("PORT must be an integer from 0 to 65535");
  process.exit(1);
}

app.disable("x-powered-by");
app.get("/", (_req, res) => {
  res.send("Hello, World!");
});
app.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ status: "ok" });
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server is running on port ${server.address().port}`);
});
server.on("error", () => {
  console.error("Unable to start HTTP server");
  process.exit(1);
});

function shutdown() {
  const timeout = setTimeout(() => process.exit(1), 5000);
  timeout.unref();
  server.close(error => {
    clearTimeout(timeout);
    process.exit(error ? 1 : 0);
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
