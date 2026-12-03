import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const html = readFileSync("index.html", "utf8");
const worker = readFileSync("worker.js", "utf8");
const config = readFileSync("wrangler.toml", "utf8");

const frontendChecks = [
  ["canonical URL", /rel=["']canonical["']/i],
  ["Worker API endpoint", /const API_URL\s*=\s*["']https:\/\//],
  ["bearer-token authentication", /Authorization\s*:\s*["']Bearer/],
  ["text-generation action", /action\s*:\s*["']text["']/],
  ["image-generation action", /action\s*:\s*["']image["']/],
  ["draft persistence", /saveDraftButton|saveDraft/],
  ["language switching", /setLanguage\s*\(/]
];
for (const [label, pattern] of frontendChecks) {
  assert.match(html, pattern, `Missing or changed frontend requirement: ${label}`);
  console.log(`✓ frontend: ${label}`);
}

const workerChecks = [
  ["CORS preflight handling", /request\.method\s*===\s*["']OPTIONS["']/],
  ["POST-only API", /request\.method\s*!==\s*["']POST["']/],
  ["session bearer token parser", /function readBearerToken\s*\(/],
  ["PBKDF2 password hashing", /PBKDF2/],
  ["authentication rate limiting", /enforceAuthRateLimit\s*\(/],
  ["daily free quota", /FREE_DAILY_LIMIT/],
  ["generation reservation/refund", /reserveGeneration\s*\(/],
  ["image generation route", /action\s*===\s*["']image["']/],
  ["text generation route", /action\s*!==\s*["']text["']/],
  ["no unverified payment activation", /No payment\/top-up action is exposed/]
];
for (const [label, pattern] of workerChecks) {
  assert.match(worker, pattern, `Missing or changed Worker requirement: ${label}`);
  console.log(`✓ Worker: ${label}`);
}

assert.match(config, /binding\s*=\s*["']AI["']/);
assert.match(config, /binding\s*=\s*["']DB["']/);
console.log("✓ Cloudflare AI and D1 bindings");

const inlineScripts = [...html.matchAll(/<script(?![^>]*application\/ld\+json)[^>]*>([\\s\\S]*?)<\\/script>/gi)]
  .map(match => match[1])
  .filter(source => source.trim());
for (let index = 0; index < inlineScripts.length; index++) {
  const tempFile = `.quality-inline-${index}.js`;
  writeFileSync(tempFile, inlineScripts[index]);
  const result = spawnSync(process.execPath, ["--check", tempFile], { encoding: "utf8" });
  unlinkSync(tempFile);
  assert.equal(result.status, 0, result.stderr || `JavaScript syntax check failed: ${tempFile}`);
}
console.log(`✓ frontend JavaScript syntax (${inlineScripts.length} inline script block(s))`);

const workerCheck = spawnSync(process.execPath, ["--check", "worker.js"], { encoding: "utf8" });
assert.equal(workerCheck.status, 0, workerCheck.stderr || "Worker JavaScript syntax check failed");
console.log("✓ Worker JavaScript syntax");
