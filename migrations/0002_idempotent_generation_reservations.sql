-- Idempotent generation reservations.
-- Apply after 0001_initial_schema.sql. Never apply the baseline to a populated DB.

CREATE TABLE IF NOT EXISTS generation_reservations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('free', 'credit')),
  usage_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'committed', 'refunded')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_generation_reservations_user_created
  ON generation_reservations(user_id, created_at);

-- A free reservation and its daily usage increment are one SQLite statement.
CREATE TRIGGER IF NOT EXISTS generation_reservation_free_insert
AFTER INSERT ON generation_reservations
WHEN NEW.source = 'free'
BEGIN
  INSERT INTO usage_daily (user_id, action, usage_date, count)
  VALUES (NEW.user_id, 'generation', NEW.usage_date, 1)
  ON CONFLICT(user_id, action, usage_date)
  DO UPDATE SET count = count + 1;
END;

-- The INSERT ... SELECT that creates a credit reservation checks the balance.
-- The trigger then debits the wallet and writes its ledger entry atomically
-- with the reservation row.
CREATE TRIGGER IF NOT EXISTS generation_reservation_credit_insert
AFTER INSERT ON generation_reservations
WHEN NEW.source = 'credit'
BEGIN
  UPDATE wallets
  SET credits = credits - 1, updated_at = unixepoch()
  WHERE user_id = NEW.user_id AND credits > 0;
  INSERT INTO credit_ledger (user_id, order_id, credit_change, reason)
  VALUES (NEW.user_id, NULL, -1, 'AI generation');
END;

-- Only the first transition from reserved to refunded has any accounting effect.
CREATE TRIGGER IF NOT EXISTS generation_reservation_refund
AFTER UPDATE OF status ON generation_reservations
WHEN OLD.status = 'reserved' AND NEW.status = 'refunded'
BEGIN
  UPDATE usage_daily
  SET count = count - 1
  WHERE NEW.source = 'free'
    AND user_id = NEW.user_id
    AND action = 'generation'
    AND usage_date = NEW.usage_date
    AND count > 0;

  UPDATE wallets
  SET credits = credits + 1, updated_at = unixepoch()
  WHERE NEW.source = 'credit' AND user_id = NEW.user_id;

  INSERT INTO credit_ledger (user_id, order_id, credit_change, reason)
  SELECT NEW.user_id, NULL, 1, 'AI generation refund'
  WHERE NEW.source = 'credit';
END;

-- Reservations are immutable except for their single terminal status change.
CREATE TRIGGER IF NOT EXISTS generation_reservation_transition_guard
BEFORE UPDATE ON generation_reservations
WHEN OLD.status <> 'reserved'
  OR NEW.status NOT IN ('committed', 'refunded')
  OR NEW.id <> OLD.id
  OR NEW.user_id <> OLD.user_id
  OR NEW.source <> OLD.source
  OR NEW.usage_date <> OLD.usage_date
BEGIN
  SELECT RAISE(ABORT, 'invalid generation reservation transition');
END;
