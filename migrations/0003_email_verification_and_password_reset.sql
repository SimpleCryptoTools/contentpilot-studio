-- One-time migration 0003: verified email and single-use account action tokens.
-- Apply after 0001 and 0002 on a reviewed non-production D1 database first.
-- Existing accounts are grandfathered as verified; newly registered accounts
-- receive NULL until the one-time verification link is redeemed.
ALTER TABLE users ADD COLUMN email_verified_at INTEGER;
UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL;

CREATE TABLE IF NOT EXISTS auth_action_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'password_reset')),
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_auth_action_tokens_user_purpose
  ON auth_action_tokens(user_id, purpose, expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_action_tokens_expiry
  ON auth_action_tokens(expires_at);
