undefined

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
