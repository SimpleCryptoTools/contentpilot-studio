/**
 * ContentPilot Studio Worker
 * Bindings required in Cloudflare production:
 *   AI  -> Workers AI
 *   DB  -> D1 database (contentpilot-db)
 *
 * Expected D1 schema: apply migrations/0001_initial_schema.sql and
 * migrations/0002_idempotent_generation_reservations.sql in order.
 * The auth_rate_limits table is also created lazily for older databases.
 *
 * Security notes:
 * - Text/image generation requires a valid session.
 * - Passwords are PBKDF2-SHA-256 hashed with a unique random salt.
 * - Session tokens are random and only their SHA-256 hashes are stored.
 * - Each account receives 3 combined text/image generations per UTC day.
 * - After the free daily quota, one purchased credit is consumed per generation.
 * - No payment/top-up action is exposed until a verified provider flow is added.
 */

const MODEL_TEXT = "@cf/qwen/qwen3-30b-a3b-fp8";
const MODEL_IMAGE = "@cf/black-forest-labs/flux-1-schnell";
const FREE_DAILY_LIMIT = 3;
const SESSION_DAYS = 30;
const PASSWORD_ITERATIONS = 100000;
const encoder = new TextEncoder();

function jsonResponse(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: corsHeaders
  });
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function randomHex(byteLength) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength || 32));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function derivePasswordHash(password, saltHex) {
  const saltBytes = new Uint8Array(
    (saltHex.match(/.{2}/g) || []).map(pair => parseInt(pair, 16))
  );
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256"
    },
    key,
    256
  );
  return Array.from(new Uint8Array(bits))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < a.length; index++) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

function readBearerToken(request) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer ([a-f0-9]{64})$/i);
  return match ? match[1].toLowerCase() : null;
}

function utcDateString() {
  return new Date().toISOString().slice(0, 10);
}

async function ensureAuthRateLimitTable(db) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      rate_key TEXT PRIMARY KEY,
      window_started_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    )
  `).run();
}


async function sendAccountEmail(env, to, subject, text) {
  // Prefer Cloudflare Email Service when the native binding is configured.
  // The staging binding is restricted to the verified QA recipient.
  if (env.EMAIL && typeof env.EMAIL.send === "function") {
    try {
      const result = await env.EMAIL.send({
        from: {
          email: env.EMAIL_FROM || "hello@mail.contentpilot.ir",
          name: "ContentPilot"
        },
        to,
        subject,
        text
      });
      return Boolean(result && result.messageId);
    } catch (error) {
      // Do not log addresses, message bodies, provider responses, or tokens.
      const code = error && typeof error.code === "string" ? error.code : "unknown";
      console.error("Cloudflare transactional email failed:", code);
      return false;
    }
  }

  // Keep the existing Resend integration as a backwards-compatible fallback.
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text })
    });
    if (!response.ok) {
      console.error("Transactional email provider returned status", response.status);
      return false;
    }
    return true;
  } catch (_) {
    console.error("Transactional email delivery failed.");
    return false;
  }
}

async function createAccountActionToken(db, userId, purpose) {
  const token = randomHex(32);
  const tokenHash = await sha256(token);
  const now = Math.floor(Date.now() / 1000);
  const ttl = purpose === "verify_email" ? 24 * 60 * 60 : 60 * 60;
  await db.batch([
    db.prepare("DELETE FROM auth_action_tokens WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL")
      .bind(userId, purpose),
    db.prepare(`
      INSERT INTO auth_action_tokens (token_hash, user_id, purpose, expires_at)
      VALUES (?, ?, ?, ?)
    `).bind(tokenHash, userId, purpose, now + ttl)
  ]);
  return token;
}

function accountActionUrl(env, parameter, token) {
  const base = env.APP_URL || "https://simplecryptotools.github.io/contentpilot-studio/";
  const url = new URL(base);
  if (url.protocol !== "https:" || url.hostname !== "simplecryptotools.github.io") {
    throw new Error("APP_URL must be the HTTPS ContentPilot application URL.");
  }
  url.searchParams.set(parameter, token);
  return url.toString();
}

async function deliverAccountAction(env, email, purpose, token) {
  try {
    const isVerification = purpose === "verify_email";
    const url = accountActionUrl(env, isVerification ? "verify_email" : "reset_password", token);
    const subject = isVerification ? "Verify your ContentPilot email" : "Reset your ContentPilot password";
    const text = isVerification
      ? "Verify your ContentPilot email using this one-time link (expires in 24 hours):\n\n" + url + "\n\nIf you did not create this account, you can ignore this message."
      : "Reset your ContentPilot password using this one-time link (expires in 1 hour):\n\n" + url + "\n\nIf you did not request this, you can ignore this message.";
    return sendAccountEmail(env, email, subject, text);
  } catch (_) {
    console.error("Transactional email link could not be prepared.");
    return false;
  }
}

async function bumpRateLimit(db, rateKey, maxAttempts, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const resetBefore = now - windowSeconds;
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits (rate_key, window_started_at, attempts)
    VALUES (?, ?, 1)
    ON CONFLICT(rate_key) DO UPDATE SET
      attempts = CASE
        WHEN auth_rate_limits.window_started_at <= ? THEN 1
        ELSE auth_rate_limits.attempts + 1
      END,
      window_started_at = CASE
        WHEN auth_rate_limits.window_started_at <= ? THEN excluded.window_started_at
        ELSE auth_rate_limits.window_started_at
      END
    RETURNING attempts
  `).bind(rateKey, now, resetBefore, resetBefore).first();

  return Number(row?.attempts || 0) <= maxAttempts;
}

async function enforceAuthRateLimit(db, request, email, action) {
  await ensureAuthRateLimitTable(db);

  const ip = request.headers.get("CF-Connecting-IP") || "unknown-client";
  const normalizedEmail = String(email || "unknown").trim().toLowerCase();
  const ipKey = await sha256(`cp:${action}:ip:${ip}`);
  const accountKey = await sha256(`cp:${action}:account:${normalizedEmail}`);

  // Per-IP and per-email limits. Raw IP/email are never stored in this table.
  const ipAllowed = await bumpRateLimit(
    db,
    `${action}:ip:${ipKey}`,
    action === "register" ? 10 : 25,
    15 * 60
  );
  const accountAllowed = await bumpRateLimit(
    db,
    `${action}:account:${accountKey}`,
    action === "register" ? 4 : 8,
    15 * 60
  );

  // Occasional cleanup of old hashed counters.
  if (Math.floor(Date.now() / 1000) % 17 === 0) {
    const cutoff = Math.floor(Date.now() / 1000) - 2 * 86400;
    await db.prepare(
      "DELETE FROM auth_rate_limits WHERE window_started_at < ?"
    ).bind(cutoff).run();
  }

  if (!ipAllowed || !accountAllowed) {
    throw httpError(
      429,
      "تعداد تلاش‌ها زیاد است. لطفاً ۱۵ دقیقه دیگر دوباره تلاش کن."
    );
  }
}

async function getAccountSnapshot(db, userId, email) {
  const today = utcDateString();
  const [wallet, usage] = await Promise.all([
    db.prepare("SELECT credits FROM wallets WHERE user_id = ?")
      .bind(userId).first(),
    db.prepare(`
      SELECT count FROM usage_daily
      WHERE user_id = ? AND action = 'generation' AND usage_date = ?
    `).bind(userId, today).first()
  ]);

  const used = Number(usage?.count || 0);
  return {
    ok: true,
    user: { id: userId, email },
    credits: Number(wallet?.credits || 0),
    freeRemaining: Math.max(0, FREE_DAILY_LIMIT - used),
    freeDailyLimit: FREE_DAILY_LIMIT
  };
}

async function authenticate(db, request) {
  const token = readBearerToken(request);
  if (!token) return null;

  const tokenHash = await sha256(token);
  const now = Math.floor(Date.now() / 1000);
  return db.prepare(`
    SELECT u.id, u.email, u.status
    FROM sessions s
    INNER JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1
  `).bind(tokenHash, now).first();
}

async function reserveGeneration(db, userId) {
  const today = utcDateString();
  const freeReservationId = crypto.randomUUID();

  // The INSERT and its trigger update usage_daily as one SQLite statement.
  // A concurrent request cannot reserve beyond the free limit.
  const freeReservation = await db.prepare(`
    INSERT INTO generation_reservations
      (id, user_id, source, usage_date, status)
    SELECT ?, ?, 'free', ?, 'reserved'
    WHERE COALESCE((
      SELECT count FROM usage_daily
      WHERE user_id = ? AND action = 'generation' AND usage_date = ?
    ), 0) < ?
    RETURNING id
  `).bind(
    freeReservationId, userId, today, userId, today, FREE_DAILY_LIMIT
  ).first();

  if (freeReservation) {
    return { id: freeReservation.id, type: "free", userId, date: today };
  }

  const creditReservationId = crypto.randomUUID();
  // The guarded INSERT and its trigger debit the wallet + write the ledger
  // atomically. No separate compensating update is needed on failure.
  const creditReservation = await db.prepare(`
    INSERT INTO generation_reservations
      (id, user_id, source, usage_date, status)
    SELECT ?, ?, 'credit', ?, 'reserved'
    WHERE EXISTS (
      SELECT 1 FROM wallets WHERE user_id = ? AND credits > 0
    )
    RETURNING id
  `).bind(
    creditReservationId, userId, today, userId
  ).first();

  if (creditReservation) {
    return { id: creditReservation.id, type: "credit", userId, date: today };
  }

  throw httpError(
    402,
    "سهمیه رایگان امروز تمام شده و اعتبار خریداری‌شده‌ای نداری."
  );
}

async function commitGeneration(db, reservation) {
  if (!reservation?.id) throw new Error("Missing generation reservation ID.");
  const result = await db.prepare(`
    UPDATE generation_reservations
    SET status = 'committed', updated_at = unixepoch()
    WHERE id = ? AND user_id = ? AND status = 'reserved'
  `).bind(reservation.id, reservation.userId).run();

  if (Number(result?.meta?.changes || 0) !== 1) {
    throw new Error("Generation reservation could not be committed.");
  }
}

async function refundGeneration(db, reservation) {
  if (!reservation?.id) return;

  // The status transition is the idempotency key. Its trigger reverses the
  // exact free/credit accounting once, in the same SQLite statement.
  await db.prepare(`
    UPDATE generation_reservations
    SET status = 'refunded', updated_at = unixepoch()
    WHERE id = ? AND user_id = ? AND status = 'reserved'
  `).bind(reservation.id, reservation.userId).run();
}

async function getUsageSnapshot(db, userId) {
  const snapshot = await getAccountSnapshot(
    db,
    userId,
    (await db.prepare("SELECT email FROM users WHERE id = ?").bind(userId).first())?.email || ""
  );
  return {
    credits: snapshot.credits,
    freeRemaining: snapshot.freeRemaining,
    freeDailyLimit: snapshot.freeDailyLimit
  };
}

export default {
  async fetch(request, env) {
    // This API uses bearer tokens rather than cookies. A wildcard CORS
    // response is therefore compatible with cross-origin fetch requests.
    // CORS is not authentication: every account and generation endpoint
    // still validates the session token below.
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
      "Content-Type": "application/json; charset=UTF-8",
      "Cache-Control": "no-store"
    };

    // Always answer the browser preflight before parsing a body or checking
    // authentication. The previous Origin comparison caused OPTIONS 403.
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return jsonResponse(
        { error: "لطفاً درخواست POST بفرستید." },
        405,
        corsHeaders
      );
    }

    if (!env.DB) {
      return jsonResponse(
        { error: "اتصال دیتابیس تنظیم نشده است." },
        503,
        corsHeaders
      );
    }

    let reservation = null;
    let userForRefund = null;

    try {
      let body;
      try {
        body = await request.json();
      } catch (_) {
        throw httpError(400, "بدنهٔ درخواست باید JSON معتبر باشد.");
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw httpError(400, "اطلاعات ارسالی معتبر نیست.");
      }

      const action = String(body.action || "text").trim();

      // REGISTER
      if (action === "register") {
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");

        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw httpError(400, "یک ایمیل معتبر وارد کن.");
        }
        if (password.length < 10 || password.length > 128) {
          throw httpError(400, "رمز عبور باید بین ۱۰ تا ۱۲۸ نویسه باشد.");
        }

        await enforceAuthRateLimit(env.DB, request, email, "register");

        const existing = await env.DB.prepare(
          "SELECT id FROM users WHERE email = ? COLLATE NOCASE LIMIT 1"
        ).bind(email).first();
        if (existing) {
          throw httpError(409, "این ایمیل قبلاً ثبت شده است. وارد حساب شو.");
        }


        const userId = crypto.randomUUID();
        const salt = randomHex(16);
        const hash = await derivePasswordHash(password, salt);

        try {
          await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO users (id, email, password_hash, password_salt, status)
              VALUES (?, ?, ?, ?, 'active')
            `).bind(userId, email, hash, salt),
            env.DB.prepare("INSERT INTO wallets (user_id, credits) VALUES (?, 0)")
              .bind(userId)
          ]);
        } catch (error) {
          if (String(error?.message || "").toLowerCase().includes("unique")) {
            throw httpError(409, "این ایمیل قبلاً ثبت شده است. وارد حساب شو.");
          }
          throw error;
        }

        const verificationToken = await createAccountActionToken(
          env.DB, userId, "verify_email"
        );
        const delivered = await deliverAccountAction(
          env, email, "verify_email", verificationToken
        );
        if (!delivered) {
          throw httpError(
            503,
            "حساب ایجاد شد، اما ارسال ایمیل فعال نیست. پس از تنظیم سرویس ایمیل، درخواست ارسال دوباره بده."
          );
        }
        return jsonResponse({
          ok: true,
          verificationRequired: true,
          message: "برای فعال‌سازی حساب، پیوند تأیید را از ایمیل خود باز کن."
        }, 202, corsHeaders);
      }

      // EMAIL VERIFICATION
      if (action === "verify_email") {
        const token = String(body.token || "");
        if (!/^[a-f0-9]{64}$/i.test(token)) {
          throw httpError(400, "پیوند تأیید معتبر نیست یا منقضی شده است.");
        }
        const now = Math.floor(Date.now() / 1000);
        const tokenHash = await sha256(token);
        const verified = await env.DB.prepare(`
          UPDATE users
          SET email_verified_at = ?
          WHERE id = (
            SELECT user_id FROM auth_action_tokens
            WHERE token_hash = ? AND purpose = 'verify_email'
              AND consumed_at IS NULL AND expires_at > ?
          )
          AND email_verified_at IS NULL
          RETURNING id, email
        `).bind(now, tokenHash, now).first();
        if (!verified) {
          throw httpError(400, "پیوند تأیید معتبر نیست یا منقضی شده است.");
        }
        const accessToken = randomHex(32);
        const accessTokenHash = await sha256(accessToken);
        await env.DB.batch([
          env.DB.prepare("UPDATE auth_action_tokens SET consumed_at = ? WHERE token_hash = ? AND consumed_at IS NULL")
            .bind(now, tokenHash),
          env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(accessTokenHash, verified.id, now + SESSION_DAYS * 86400)
        ]);
        const snapshot = await getAccountSnapshot(env.DB, verified.id, verified.email);
        snapshot.accessToken = accessToken;
        return jsonResponse(snapshot, 200, corsHeaders);
      }

      // RESEND EMAIL VERIFICATION (generic response for unknown addresses)
      if (action === "resend_verification") {
        const email = String(body.email || "").trim().toLowerCase();
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw httpError(400, "یک ایمیل معتبر وارد کن.");
        }
        await enforceAuthRateLimit(env.DB, request, email, "verify");
        const user = await env.DB.prepare(`
          SELECT id, email FROM users
          WHERE email = ? COLLATE NOCASE AND email_verified_at IS NULL
          LIMIT 1
        `).bind(email).first();
        if (user) {
          const token = await createAccountActionToken(env.DB, user.id, "verify_email");
          await deliverAccountAction(env, user.email, "verify_email", token);
        }
        return jsonResponse({ ok: true, message: "اگر حساب نیازمند تأیید باشد، ایمیل راهنما ارسال می‌شود." }, 202, corsHeaders);
      }

      // REQUEST PASSWORD RESET (always returns the same public response)
      if (action === "request_password_reset") {
        const email = String(body.email || "").trim().toLowerCase();
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw httpError(400, "یک ایمیل معتبر وارد کن.");
        }
        await enforceAuthRateLimit(env.DB, request, email, "password_reset");
        const user = await env.DB.prepare(
          "SELECT id, email FROM users WHERE email = ? COLLATE NOCASE AND email_verified_at IS NOT NULL LIMIT 1"
        ).bind(email).first();
        if (user) {
          const token = await createAccountActionToken(env.DB, user.id, "password_reset");
          await deliverAccountAction(env, user.email, "password_reset", token);
        }
        return jsonResponse({
          ok: true,
          message: "اگر حساب تأییدشده‌ای با این ایمیل وجود داشته باشد، راهنمای بازیابی ارسال می‌شود."
        }, 202, corsHeaders);
      }

      // RESET PASSWORD: token is single-use; all existing sessions are revoked.
      if (action === "reset_password") {
        const token = String(body.token || "");
        const password = String(body.password || "");
        if (!/^[a-f0-9]{64}$/i.test(token)) {
          throw httpError(400, "پیوند بازیابی معتبر نیست یا منقضی شده است.");
        }
        if (password.length < 10 || password.length > 128) {
          throw httpError(400, "رمز عبور باید بین ۱۰ تا ۱۲۸ نویسه باشد.");
        }
        const salt = randomHex(16);
        const hash = await derivePasswordHash(password, salt);
        const now = Math.floor(Date.now() / 1000);
        const tokenHash = await sha256(token);
        const results = await env.DB.batch([
          env.DB.prepare(`
            UPDATE auth_action_tokens SET consumed_at = ?
            WHERE token_hash = ? AND purpose = 'password_reset'
              AND consumed_at IS NULL AND expires_at > ?
            RETURNING user_id
          `).bind(now, tokenHash, now),
          env.DB.prepare(`
            UPDATE users SET password_hash = ?, password_salt = ?
            WHERE id = (
              SELECT user_id FROM auth_action_tokens
              WHERE token_hash = ? AND purpose = 'password_reset' AND consumed_at = ?
            )
          `).bind(hash, salt, tokenHash, now),
          env.DB.prepare(`
            DELETE FROM sessions
            WHERE user_id = (
              SELECT user_id FROM auth_action_tokens
              WHERE token_hash = ? AND purpose = 'password_reset' AND consumed_at = ?
            )
          `).bind(tokenHash, now)
        ]);
        if (Number(results?.[0]?.meta?.changes || 0) !== 1) {
          throw httpError(400, "پیوند بازیابی معتبر نیست یا منقضی شده است.");
        }
        return jsonResponse({ ok: true, message: "رمز عبور تغییر کرد. دوباره وارد حساب شو." }, 200, corsHeaders);
      }

      // LOGIN
      if (action === "login") {
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");

        if (email.length > 254 || password.length > 128 || !email) {
          throw httpError(400, "ایمیل یا رمز عبور معتبر نیست.");
        }

        await enforceAuthRateLimit(env.DB, request, email, "login");

        const user = await env.DB.prepare(`
          SELECT id, email, password_hash, password_salt, status, email_verified_at
          FROM users WHERE email = ? COLLATE NOCASE LIMIT 1
        `).bind(email).first();

        if (!user || user.status !== "active") {
          throw httpError(401, "ایمیل یا رمز عبور اشتباه است.");
        }
        if (!user.email_verified_at) {
          throw httpError(403, "ابتدا ایمیل خود را تأیید کن. در صورت نیاز، درخواست ارسال دوباره بده.");
        }

        const candidateHash = await derivePasswordHash(password, user.password_salt);
        if (!constantTimeEqual(candidateHash, user.password_hash)) {
          throw httpError(401, "ایمیل یا رمز عبور اشتباه است.");
        }

        const accessToken = randomHex(32);
        const tokenHash = await sha256(accessToken);
        const now = Math.floor(Date.now() / 1000);
        const expiresAt = now + SESSION_DAYS * 86400;

        await env.DB.batch([
          env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?")
            .bind(user.id, now),
          env.DB.prepare(`
            INSERT INTO sessions (token_hash, user_id, expires_at)
            VALUES (?, ?, ?)
          `).bind(tokenHash, user.id, expiresAt)
        ]);

        const snapshot = await getAccountSnapshot(env.DB, user.id, user.email);
        snapshot.accessToken = accessToken;
        return jsonResponse(snapshot, 200, corsHeaders);
      }

      // LOGOUT
      if (action === "logout") {
        const token = readBearerToken(request);
        if (token) {
          await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
            .bind(await sha256(token)).run();
        }
        return jsonResponse({ ok: true }, 200, corsHeaders);
      }

      // ALL OTHER ACTIONS REQUIRE A VALID SESSION.
      const currentUser = await authenticate(env.DB, request);
      if (!currentUser || currentUser.status !== "active") {
        throw httpError(401, "برای استفاده از ابزار ابتدا وارد حساب خود شو.");
      }
      userForRefund = currentUser.id;

      // ACCOUNT SNAPSHOT
      if (action === "me") {
        return jsonResponse(
          await getAccountSnapshot(env.DB, currentUser.id, currentUser.email),
          200,
          corsHeaders
        );
      }

      // IMAGE GENERATION
      if (action === "image") {
        if (!env.AI) throw httpError(503, "اتصال هوش مصنوعی تنظیم نشده است.");
        const prompt = String(body.prompt || body.topic || "").trim();
        const imageType = String(body.imageType || "post").trim();
        const supportedImageTypes = ["post", "story", "product", "cover"];
        if (!supportedImageTypes.includes(imageType)) {
          throw httpError(400, "نوع تصویر پشتیبانی نمی‌شود.");
        }

        if (!prompt) throw httpError(400, "توضیح تصویر را وارد کن.");
        if (prompt.length > 1400) {
          throw httpError(400, "توضیح تصویر بیش از حد طولانی است.");
        }

        reservation = await reserveGeneration(env.DB, currentUser.id);

        const styles = {
          post: "Square social media advertising image, balanced composition.",
          story: "Portrait social media story composition with safe margins.",
          product: "Premium commercial product photography with studio lighting.",
          cover: "Cinematic video cover composition with professional lighting."
        };

        const imagePrompt = `
Create a high-quality professional marketing image.
Purpose: ${styles[imageType] || styles.post}
Main subject: ${prompt}
Use beautiful lighting, refined composition, realistic details and harmonious colors.
Do not include text, logos, watermarks or signatures.
Create only the visual image.
`;

        const imageResult = await env.AI.run(MODEL_IMAGE, {
          prompt: imagePrompt,
          steps: 4
        });

        if (!imageResult || typeof imageResult.image !== "string" || !imageResult.image) {
          throw new Error("Image model returned no image.");
        }

        const usage = await getUsageSnapshot(env.DB, currentUser.id);
        await commitGeneration(env.DB, reservation);
        reservation = null;
        return jsonResponse({
          imageData: "data:image/jpeg;base64," + imageResult.image,
          imageType,
          usage
        }, 200, corsHeaders);
      }

      // TEXT GENERATION (default action and action=text)
      if (action !== "text") {
        throw httpError(400, "عملیات درخواستی شناخته نشد.");
      }

      if (!env.AI) throw httpError(503, "اتصال هوش مصنوعی تنظیم نشده است.");

      const topic = String(body.topic || "").trim();
      const kind = String(body.kind || "social").trim();
      const supportedKinds = ["social", "video", "product", "ideas", "caption", "hashtags", "story", "ad", "email", "blog", "seo", "reply", "repurpose"];
      if (!supportedKinds.includes(kind)) {
        throw httpError(400, "نوع محتوای درخواستی پشتیبانی نمی‌شود.");
      }
      const outputLanguage = String(body.outputLanguage || body.language || "en").toLowerCase();
      const supportedLanguages = {
        en: "English", fa: "Persian", es: "Spanish", fr: "French",
        de: "German", pt: "Portuguese", ar: "Arabic", hi: "Hindi",
        ja: "Japanese", it: "Italian", tr: "Turkish"
      };
      if (!supportedLanguages[outputLanguage]) {
        throw httpError(400, "زبان خروجی پشتیبانی نمی‌شود.");
      }
      const language = outputLanguage;

      if (!topic) throw httpError(400, "لطفاً موضوع محتوا را وارد کن.");
      if (topic.length > 500) {
        throw httpError(400, "موضوع باید کمتر از ۵۰۰ نویسه باشد.");
      }

      reservation = await reserveGeneration(env.DB, currentUser.id);

      const formats = {
        social: "a polished social media post",
        video: "a short-form video script with hook, scenes, voice-over and call to action",
        product: "a persuasive, factual product description with benefits and call to action",
        ideas: "exactly five distinct, actionable content ideas",
        caption: "an engaging caption with a strong opening and natural call to action",
        hashtags: "relevant niche, audience and broad hashtags; never claim live trend data",
        story: "five social story frames with concise on-screen copy and interaction ideas",
        ad: "three advertising copy variations with different hooks and calls to action",
        email: "a marketing email with subject, preview text, body and one call to action",
        blog: "a structured blog article with title, introduction, headings and conclusion",
        seo: "an SEO title, meta description, URL slug and search-intent outline",
        reply: "an empathetic customer-support reply; do not invent policies, refunds or order facts",
        repurpose: "a content repurposing kit for Instagram, TikTok, LinkedIn and an email newsletter"
      };
      const contentType = formats[kind] || formats.social;
      const languageName = supportedLanguages[language];
      const systemPrompt = `You are an expert multilingual content strategist and copywriter. Write naturally and idiomatically in ${languageName}. Respect cultural context and local conventions. Return only the final deliverable. Never reveal reasoning or planning. Do not invent facts, statistics, prices, testimonials, product claims, legal promises or policies. Do not make unsupported medical or financial claims. If essential facts are missing, use clearly marked placeholders instead of guessing. Make the result useful, specific and ready for human review before publishing.`;
      const userPrompt = `/no_think\n\nTopic / source material: ${topic}\nDeliverable: ${contentType}\nOutput language: ${languageName}\n\nUse clear structure, concise language and platform-appropriate formatting. Never pretend to have checked live trends, search volume or analytics. Return only the finished content in ${languageName}.`;

      const result = await env.AI.run(MODEL_TEXT, {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        max_tokens: 1400,
        temperature: 0.7,
        top_p: 0.8,
        top_k: 20,
        repetition_penalty: 1.08
      });

      let generatedText = "";
      if (typeof result?.response === "string") {
        generatedText = result.response;
      } else if (typeof result?.choices?.[0]?.message?.content === "string") {
        generatedText = result.choices[0].message.content;
      }
      generatedText = generatedText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      if (!generatedText) throw new Error("AI returned an empty response.");

      const usage = await getUsageSnapshot(env.DB, currentUser.id);
      await commitGeneration(env.DB, reservation);
      reservation = null;
      return jsonResponse({ text: generatedText, usage }, 200, corsHeaders);

    } catch (error) {
      console.error("ContentPilot Worker error:", error);

      if (reservation && userForRefund) {
        try {
          await refundGeneration(env.DB, reservation);
        } catch (refundError) {
          console.error("Generation refund error:", refundError);
        }
      }

      const status = Number(error?.status) || 500;
      const message = status === 400 || status === 401 || status === 402 || status === 403 || status === 409 || status === 429 || status === 503
        ? error.message
        : "تولید محتوا انجام نشد. اتصال هوش مصنوعی یا دیتابیس را بررسی کن.";

      return jsonResponse({ error: message }, status, corsHeaders);
    }
  }
};