const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
let child, base, exit;
function start(port) {
  return spawn(process.execPath, ["test.js"], {
    cwd: root, env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"]
  });
}
before(async () => {
  child = start(0);
  exit = once(child, "exit");
  let output = "";
  let timer;
  try {
    base = await Promise.race([
      new Promise((resolve, reject) => {
        child.stdout.on("data", chunk => {
          output += chunk;
          const m = output.match(/Server is running on port (\d+)/);
          if (m) resolve("http://127.0.0.1:" + m[1]);
        });
        child.once("error", reject);
        child.once("exit", code => reject(Error("server exited " + code)));
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error("startup timeout")), 5000);
      })
    ]);
  } finally { clearTimeout(timer); }
});
after(async () => {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill("SIGTERM");
    const killer = setTimeout(() => child.kill("SIGKILL"), 6000);
    try { await exit; } finally { clearTimeout(killer); }
  }
});
test("root preserves existing response with no framework fingerprint", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "Hello, World!");
  assert.equal(r.headers.has("x-powered-by"), false);
});
test("health endpoint returns uncached JSON", async () => {
  const r = await fetch(base + "/healthz");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(await r.json(), { status: "ok" });
});
test("unregistered routes return 404", async () => {
  const r = await fetch(base + "/not-a-route");
  assert.equal(r.status, 404);
  await r.text();
});
test("invalid port fails closed", async () => {
  const bad = start("not-a-port");
  const [code, signal] = await once(bad, "exit");
  assert.equal(code, 1);
  assert.equal(signal, null);
});
test("occupied port refuses startup", async () => {
  const duplicate = start(new URL(base).port);
  const [code] = await once(duplicate, "exit");
  assert.equal(code, 1);
});
test("SIGTERM stops server cleanly", async () => {
  child.kill("SIGTERM");
  const [code, signal] = await exit;
  assert.equal(code, 0);
  assert.equal(signal, null);
  await assert.rejects(fetch(base + "/healthz"));
});
