const assert = require("node:assert/strict");

const base = process.env.STAGING_WORKER_URL;
assert.ok(base, "STAGING_WORKER_URL must be set");

async function run() {
  const get = await fetch(base, { method: "GET" });
  assert.equal(get.status, 405, "GET must be rejected");

  const preflight = await fetch(base, {
    method: "OPTIONS",
    headers: {
      Origin: "https://simplecryptotools.github.io",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,authorization"
    }
  });
  assert.equal(preflight.status, 204, "CORS preflight must succeed");
  assert.equal(preflight.headers.get("access-control-allow-origin"), "*");

  const malformed = await fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{"
  });
  assert.equal(malformed.status, 400, "malformed JSON must be rejected");
  assert.match((await malformed.json()).error, /JSON/);

  const invalidShape = await fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "[]"
  });
  assert.equal(invalidShape.status, 400, "non-object JSON must be rejected");

  const protectedAction = await fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "me" })
  });
  assert.equal(protectedAction.status, 401, "account data must require authentication");

  console.log("Staging Worker HTTP smoke tests passed (5 checks).");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
