import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const html = readFileSync("index.html", "utf8"); const worker = readFileSync("worker.js", "utf8"); const config = readFileSync("wrangler.toml", "utf8"); const schema = readFileSync("migrations/0001_initial_schema.sql", "utf8"); const reservationMigration = readFileSync("migrations/0002_idempotent_generation_reservations.sql", "utf8");
const frontendChecks = [["canonical URL", /rel=["']canonical["']/i], ["Worker API endpoint", /const API_URL\s*=\s*["']https:\/\//], ["bearer-token authentication", /headers\.Authorization\s*=\s*["']Bearer/], ["draft persistence", /saveDraftButton|saveDraft/], ["draft field validation", /typeof x\.topic === "string"/], ["calendar date validation", /parsed\.getUTCFullYear\(\) === year/], ["calendar locale validation", /item\.language != null && !\["en", "fa", "es"/], ["calendar enum validation", /includes\(item\.platform\)/], ["language switching", /setLanguage\s*\(/]];
for (const [label, pattern] of frontendChecks) { assert.match(html, pattern, "Missing or changed frontend requirement: " + label); console.log("✓ frontend: " + label); }
const workerChecks = [["CORS preflight handling", /request\.method\s*===\s*["']OPTIONS["']/], ["POST-only API", /request\.method\s*!==\s*["']POST["']/], ["session bearer token parser", /function readBearerToken\s*\(/], ["PBKDF2 password hashing", /PBKDF2/], ["authentication rate limiting", /enforceAuthRateLimit\s*\(/], ["daily free quota", /FREE_DAILY_LIMIT/], ["generation reservation/refund", /reserveGeneration\s*\(/], ["image generation route", /action\s*===\s*["']image["']/], ["text generation route", /action\s*!==\s*["']text["']/], ["unsupported content kinds rejected", /supportedKinds\.includes\(kind\)/], ["unsupported image formats rejected", /supportedImageTypes/], ["no unverified payment activation", /No payment\/top-up action is exposed/]];
for (const [label, pattern] of workerChecks) { assert.match(worker, pattern, "Missing or changed Worker requirement: " + label); console.log("✓ Worker: " + label); }
assert.match(config, /binding\s*=\s*["']AI["']/); assert.match(config, /binding\s*=\s*["']DB["']/); console.log("✓ Cloudflare AI and D1 bindings");
for (const table of ["users", "sessions", "wallets", "orders", "credit_ledger", "usage_daily", "auth_rate_limits"]) {
  assert.ok(schema.includes("CREATE TABLE IF NOT EXISTS " + table + " ("), "Missing D1 baseline table: " + table);
}
assert.match(schema, /credits INTEGER NOT NULL DEFAULT 0 CHECK \(credits >= 0\)/i);
assert.match(schema, /PRIMARY KEY \(user_id, action, usage_date\)/i);
console.log("✓ D1 baseline schema and quota constraints");
assert.match(worker, /async function commitGeneration\s*\(/);
assert.match(worker, /async function refundGeneration\s*\(/);
assert.ok(worker.includes("status = 'committed'") && worker.includes("status = 'reserved'"), "Missing guarded commit transition");
assert.ok(worker.includes("status = 'refunded'") && worker.includes("status = 'reserved'"), "Missing guarded refund transition");
for (const trigger of ["generation_reservation_free_insert", "generation_reservation_credit_insert", "generation_reservation_refund", "generation_reservation_transition_guard"]) {
  assert.ok(reservationMigration.includes(trigger), "Missing reservation trigger: " + trigger);
}
console.log("✓ idempotent reservation state transitions and accounting triggers");
const preflight = readFileSync("scripts/preflight-existing-d1.sql", "utf8");
assert.match(preflight, /sqlite_master/);
assert.ok(preflight.includes("PRAGMA table_info(users)"), "Missing users table inspection");
assert.match(preflight, /PRAGMA foreign_key_check/i);
const preflightSql = preflight.replace(/^--.*$/gm, "");
assert.ok(!/\b(CREATE|ALTER|INSERT|UPDATE|DELETE|DROP)\b/i.test(preflightSql), "D1 preflight must remain read-only");
console.log("✓ existing-D1 preflight is metadata-only and read-only");
const staleReservations = readFileSync("scripts/inspect-stale-reservations.sql", "utf8");
const staleSql = staleReservations.replace(/^--.*$/gm, "");
assert.match(staleSql, /FROM generation_reservations/i);
assert.match(staleSql, /status\s*=\s*'reserved'/i);
assert.match(staleSql, /created_at\s*<\s*unixepoch\(\)\s*-\s*900/i);
assert.ok(!/\b(CREATE|ALTER|INSERT|UPDATE|DELETE|DROP)\b/i.test(staleSql), "Stale reservation inspection must remain read-only");
console.log("✓ stale reservation diagnostic is read-only");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/application\/ld\+json/i.test(m[1])).map(m => m[2]).filter(s => s.trim());
for (let i = 0; i < scripts.length; i++) { const file = ".quality-inline-" + i + ".js"; writeFileSync(file, scripts[i]); const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" }); unlinkSync(file); assert.equal(result.status, 0, result.stderr || "Frontend inline JavaScript syntax failed"); }
console.log("✓ frontend JavaScript syntax (" + scripts.length + " inline script block(s))");
const workerCheck = spawnSync(process.execPath, ["--check", "worker.js"], { encoding: "utf8" }); assert.equal(workerCheck.status, 0, workerCheck.stderr || "Worker JavaScript syntax failed"); console.log("✓ Worker JavaScript syntax");
