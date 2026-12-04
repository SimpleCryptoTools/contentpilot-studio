import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";

test("answers browser CORS preflight without requiring bindings", async () => {
  const request = new Request("https://worker.test/api", {
    method: "OPTIONS",
    headers: {
      Origin: "https://simplecryptotools.github.io",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,authorization"
    }
  });
  const response = await worker.fetch(request, {});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(response.headers.get("Access-Control-Allow-Methods") || "", /POST/);
  assert.match(response.headers.get("Access-Control-Allow-Headers") || "", /Authorization/i);
});

test("rejects non-POST API requests", async () => {
  const response = await worker.fetch(
    new Request("https://worker.test/api", { method: "GET" }),
    {}
  );
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const body = await response.json();
  assert.equal(typeof body.error, "string");
});

test("reports missing Cloudflare bindings safely", async () => {
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "text" })
    }),
    {}
  );
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /دیتابیس|هوش مصنوعی/);
});


test("rejects malformed JSON with a client error", async () => {
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{invalid-json"
    }),
    { DB: {}, AI: {} }
  );
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /JSON/);
});

for (const action of ["me", "text", "image"]) {
  test("requires authentication for " + action + " action", async () => {
    const response = await worker.fetch(
      new Request("https://worker.test/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, topic: "A sample topic" })
      }),
      { DB: {}, AI: { run: async () => ({ response: "should not run" }) } }
    );
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.match(body.error, /وارد حساب/);
  });
}


test("logout remains available when the AI binding is absent", async () => {
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" })
    }),
    { DB: {} }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test("account authentication is not blocked by a missing AI binding", async () => {
  const db = {
    prepare() {
      return {
        bind() { return this; },
        async first() { return null; }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + "a".repeat(64)
      },
      body: JSON.stringify({ action: "me" })
    }),
    { DB: db }
  );
  assert.equal(response.status, 401);
});

test("rejects unsupported content formats before reserving quota", async () => {
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes("FROM sessions s")) {
            return { id: "test-user", email: "test@example.com", status: "active" };
          }
          throw new Error("Unexpected database query before format validation");
        }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + "a".repeat(64)
      },
      body: JSON.stringify({
        action: "text",
        topic: "A sample topic",
        kind: "not-a-supported-format"
      })
    }),
    { DB: db, AI: { run: async () => { throw new Error("AI must not run"); } } }
  );
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /پشتیبانی نمی‌شود/);
});

test("rejects unsupported image formats before reserving quota", async () => {
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes("FROM sessions s")) {
            return { id: "test-user", email: "test@example.com", status: "active" };
          }
          throw new Error("Unexpected database query before image format validation");
        }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + "a".repeat(64)
      },
      body: JSON.stringify({
        action: "image",
        prompt: "A sample product photo",
        imageType: "not-a-supported-format"
      })
    }),
    { DB: db, AI: { run: async () => { throw new Error("AI must not run"); } } }
  );
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /پشتیبانی نمی‌شود/);
});


test("rejects expired bearer sessions", async () => {
  let queriedSession = false;
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes("FROM sessions s")) {
            queriedSession = true;
            assert.match(sql, /s\.expires_at\s*>\s*\?/);
            return null;
          }
          return null;
        }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + "b".repeat(64)
      },
      body: JSON.stringify({ action: "me" })
    }),
    { DB: db }
  );
  assert.equal(queriedSession, true);
  assert.equal(response.status, 401);
});

test("rejects authenticated sessions belonging to disabled accounts", async () => {
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes("FROM sessions s")) {
            return { id: "disabled-user", email: "disabled@example.com", status: "disabled" };
          }
          return null;
        }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + "c".repeat(64)
      },
      body: JSON.stringify({ action: "me" })
    }),
    { DB: db }
  );
  assert.equal(response.status, 401);
});

test("rejects JSON arrays instead of treating them as API request objects", async () => {
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([{ action: "logout" }])
    }),
    { DB: {} }
  );
  assert.equal(response.status, 400);
});

test("rejects unknown actions without invoking the AI provider", async () => {
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes("FROM sessions s")) {
            return { id: "test-user", email: "test@example.com", status: "active" };
          }
          return null;
        }
      };
    }
  };
  let aiCalled = false;
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + "d".repeat(64)
      },
      body: JSON.stringify({ action: "admin" })
    }),
    { DB: db, AI: { run: async () => { aiCalled = true; return {}; } } }
  );
  assert.equal(response.status, 400);
  assert.equal(aiCalled, false);
});


test("logout deletes only the SHA-256 hash of the supplied bearer token", async () => {
  const { createHash } = await import("node:crypto");
  const token = "f".repeat(64);
  const expectedHash = createHash("sha256").update(token).digest("hex");
  let deleteArgs = null;
  let deleteSql = "";
  const db = {
    prepare(sql) {
      deleteSql = sql;
      return {
        bind(...args) { deleteArgs = args; return this; },
        async run() { return { success: true, meta: { changes: 1 } }; }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({ action: "logout" })
    }),
    { DB: db }
  );
  assert.equal(response.status, 200);
  assert.match(deleteSql, /DELETE FROM sessions WHERE token_hash = \\?/);
  assert.deepEqual(deleteArgs, [expectedHash]);
  assert.notEqual(deleteArgs[0], token);
});

test("rejects malformed bearer token formats without querying session storage", async () => {
  let queried = false;
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() { queried = true; return null; }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer not-a-64-character-hex-token"
      },
      body: JSON.stringify({ action: "me" })
    }),
    { DB: db }
  );
  assert.equal(response.status, 401);
  assert.equal(queried, false);
});


test("enforces the per-account login attempt limit before querying credentials", async () => {
  const attempts = new Map();
  let credentialLookupCount = 0;
  const db = {
    prepare(sql) {
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async run() { return { success: true, meta: { changes: 0 } }; },
        async first() {
          if (sql.includes("INSERT INTO auth_rate_limits")) {
            const key = args[0];
            const next = (attempts.get(key) || 0) + 1;
            attempts.set(key, next);
            return { attempts: next };
          }
          if (sql.includes("FROM users WHERE email")) {
            credentialLookupCount++;
            return null;
          }
          return null;
        }
      };
    }
  };

  for (let index = 0; index < 8; index++) {
    const response = await worker.fetch(
      new Request("https://worker.test/api", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.10"
        },
        body: JSON.stringify({
          action: "login",
          email: "LIMIT@example.com",
          password: "wrong-password"
        })
      }),
      { DB: db }
    );
    assert.equal(response.status, 401);
  }

  assert.equal(credentialLookupCount, 8);
  const blocked = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": "203.0.113.10"
      },
      body: JSON.stringify({
        action: "login",
        email: "limit@example.com",
        password: "wrong-password"
      })
    }),
    { DB: db }
  );
  assert.equal(blocked.status, 429);
  assert.equal(credentialLookupCount, 8);
});


test("blocks login for an account whose email is not verified", async () => {
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async run() { return { success: true, meta: { changes: 0 } }; },
        async first() {
          if (sql.includes("INSERT INTO auth_rate_limits")) return { attempts: 1 };
          if (sql.includes("FROM users WHERE email")) {
            return {
              id: "pending-user",
              email: "pending@example.com",
              password_hash: "unused",
              password_salt: "unused",
              status: "active",
              email_verified_at: null
            };
          }
          return null;
        }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "login",
        email: "pending@example.com",
        password: "a-long-enough-password"
      })
    }),
    { DB: db }
  );
  assert.equal(response.status, 403);
  assert.match((await response.json()).error, /ایمیل/);
});

test("password reset request uses a generic response for an unknown email", async () => {
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async run() { return { success: true, meta: { changes: 0 } }; },
        async first() {
          if (sql.includes("INSERT INTO auth_rate_limits")) return { attempts: 1 };
          if (sql.includes("SELECT id, email FROM users")) return null;
          return null;
        }
      };
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request_password_reset", email: "unknown@example.com" })
    }),
    { DB: db }
  );
  assert.equal(response.status, 202);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.match(body.message, /اگر حساب/);
  assert.equal(JSON.stringify(body).includes("unknown@example.com"), false);
});

test("rejects malformed password-reset tokens before touching storage", async () => {
  let queried = false;
  const db = {
    prepare() {
      queried = true;
      throw new Error("Database must not be queried for malformed token");
    }
  };
  const response = await worker.fetch(
    new Request("https://worker.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_password", token: "not-a-token", password: "long-enough-password" })
    }),
    { DB: db }
  );
  assert.equal(response.status, 400);
  assert.equal(queried, false);
});
