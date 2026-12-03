import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const html = readFileSync("index.html", "utf8"); const worker = readFileSync("worker.js", "utf8"); const config = readFileSync("wrangler.toml", "utf8");
const frontendChecks = [["canonical URL", /rel=["']canonical["']/i], ["Worker API endpoint", /const API_URL\s*=\s*["']https:\/\//], ["bearer-token authentication", /headers\.Authorization\s*=\s*["']Bearer/], ["draft persistence", /saveDraftButton|saveDraft/], ["language switching", /setLanguage\s*\(/]];
for (const [label, pattern] of frontendChecks) { assert.match(html, pattern, "Missing or changed frontend requirement: " + label); console.log("✓ frontend: " + label); }
const workerChecks = [["CORS preflight handling", /request\.method\s*===\s*["']OPTIONS["']/], ["POST-only API", /request\.method\s*!==\s*["']POST["']/], ["session bearer token parser", /function readBearerToken\s*\(/], ["PBKDF2 password hashing", /PBKDF2/], ["authentication rate limiting", /enforceAuthRateLimit\s*\(/], ["daily free quota", /FREE_DAILY_LIMIT/], ["generation reservation/refund", /reserveGeneration\s*\(/], ["image generation route", /action\s*===\s*["']image["']/], ["text generation route", /action\s*!==\s*["']text["']/], ["no unverified payment activation", /No payment\/top-up action is exposed/]];
for (const [label, pattern] of workerChecks) { assert.match(worker, pattern, "Missing or changed Worker requirement: " + label); console.log("✓ Worker: " + label); }
assert.match(config, /binding\s*=\s*["']AI["']/); assert.match(config, /binding\s*=\s*["']DB["']/); console.log("✓ Cloudflare AI and D1 bindings");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/application\/ld\+json/i.test(m[1])).map(m => m[2]).filter(s => s.trim());
for (let i = 0; i < scripts.length; i++) { const file = ".quality-inline-" + i + ".js"; writeFileSync(file, scripts[i]); const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" }); unlinkSync(file); assert.equal(result.status, 0, result.stderr || "Frontend inline JavaScript syntax failed"); }
console.log("✓ frontend JavaScript syntax (" + scripts.length + " inline script block(s))");
const workerCheck = spawnSync(process.execPath, ["--check", "worker.js"], { encoding: "utf8" }); assert.equal(workerCheck.status, 0, workerCheck.stderr || "Worker JavaScript syntax failed"); console.log("✓ Worker JavaScript syntax");
