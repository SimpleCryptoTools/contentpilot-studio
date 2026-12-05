import sqlite3
from pathlib import Path

db = sqlite3.connect(":memory:")
root = Path(__file__).resolve().parents[1]
db.executescript((root / "migrations/0001_initial_schema.sql").read_text())
db.executescript((root / "migrations/0002_idempotent_generation_reservations.sql").read_text())

db.execute(
    "INSERT INTO users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)",
    ("u1", "test@example.com", "hash", "salt"),
)
db.execute("INSERT INTO wallets (user_id, credits) VALUES ('u1', 2)")
# Email-auth migration: preserve existing users as verified, new users start unverified.
db.executescript((root / "migrations/0003_email_verification_and_password_reset.sql").read_text())
assert db.execute("SELECT email_verified_at FROM users WHERE id='u1'").fetchone()[0] is not None
db.execute("INSERT INTO users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)",
           ("u-new", "new@example.com", "hash", "salt"))
assert db.execute("SELECT email_verified_at FROM users WHERE id='u-new'").fetchone() == (None,)
db.execute("INSERT INTO auth_action_tokens (token_hash, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)",
           ("hashed-action-token", "u-new", "verify_email", 9999999999))
assert db.execute("SELECT COUNT(*) FROM auth_action_tokens WHERE token_hash='hashed-action-token'").fetchone() == (1,)
try:
    db.execute("INSERT INTO auth_action_tokens (token_hash, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)",
               ("bad-purpose-token", "u-new", "other", 9999999999))
    raise AssertionError("Expected action-token purpose constraint")
except sqlite3.IntegrityError:
    pass


def reserve_free(reservation_id):
    return db.execute("""
        INSERT INTO generation_reservations (id, user_id, source, usage_date, status)
        SELECT ?, 'u1', 'free', '2026-12-03', 'reserved'
        WHERE COALESCE((
            SELECT count FROM usage_daily
            WHERE user_id = 'u1' AND action = 'generation' AND usage_date = '2026-12-03'
        ), 0) < 3
        RETURNING id
    """, (reservation_id,)).fetchone()

for n in range(3):
    assert reserve_free(f"free-{n}") == (f"free-{n}",)
assert reserve_free("free-over-limit") is None
assert db.execute("SELECT count FROM usage_daily WHERE user_id='u1'").fetchone() == (3,)

# Repeated refund only decrements the one reservation once.
db.execute("""
    UPDATE generation_reservations SET status='refunded'
    WHERE id='free-0' AND status='reserved'
""")
db.execute("""
    UPDATE generation_reservations SET status='refunded'
    WHERE id='free-0' AND status='reserved'
""")
assert db.execute("SELECT count FROM usage_daily WHERE user_id='u1'").fetchone() == (2,)
assert reserve_free("free-after-refund") == ("free-after-refund",)

# A committed reservation cannot later be refunded.
db.execute("""
    UPDATE generation_reservations SET status='committed'
    WHERE id='free-1' AND status='reserved'
""")
db.execute("""
    UPDATE generation_reservations SET status='refunded'
    WHERE id='free-1' AND status='reserved'
""")
assert db.execute("SELECT count FROM usage_daily WHERE user_id='u1'").fetchone() == (3,)

def reserve_credit(reservation_id):
    return db.execute("""
        INSERT INTO generation_reservations (id, user_id, source, usage_date, status)
        SELECT ?, 'u1', 'credit', '2026-12-03', 'reserved'
        WHERE EXISTS (SELECT 1 FROM wallets WHERE user_id='u1' AND credits > 0)
        RETURNING id
    """, (reservation_id,)).fetchone()

assert reserve_credit("credit-1") == ("credit-1",)
assert reserve_credit("credit-2") == ("credit-2",)
assert reserve_credit("credit-overdraw") is None
assert db.execute("SELECT credits FROM wallets WHERE user_id='u1'").fetchone() == (0,)
assert db.execute("SELECT SUM(credit_change) FROM credit_ledger WHERE user_id='u1'").fetchone() == (-2,)

# Repeated credit refund restores one credit and creates one ledger entry.
for _ in range(2):
    db.execute("""
        UPDATE generation_reservations SET status='refunded'
        WHERE id='credit-1' AND status='reserved'
    """)
assert db.execute("SELECT credits FROM wallets WHERE user_id='u1'").fetchone() == (1,)
assert db.execute("SELECT SUM(credit_change) FROM credit_ledger WHERE user_id='u1'").fetchone() == (-1,)

db.execute("""
    UPDATE generation_reservations SET status='committed'
    WHERE id='credit-2' AND status='reserved'
""")
db.execute("""
    UPDATE generation_reservations SET status='refunded'
    WHERE id='credit-2' AND status='reserved'
""")
assert db.execute("SELECT credits FROM wallets WHERE user_id='u1'").fetchone() == (1,)

# A ledger failure must roll back the reservation row and wallet debit too.
db.execute("""
    CREATE TRIGGER reject_generation_debit
    BEFORE INSERT ON credit_ledger
    WHEN NEW.reason = 'AI generation'
    BEGIN
        SELECT RAISE(ABORT, 'simulated ledger write failure');
    END
""")
try:
    reserve_credit("credit-rollback")
    raise AssertionError("Expected simulated ledger failure")
except sqlite3.IntegrityError:
    pass
assert db.execute("SELECT credits FROM wallets WHERE user_id='u1'").fetchone() == (1,)
assert db.execute("SELECT id FROM generation_reservations WHERE id='credit-rollback'").fetchone() is None
db.execute("DROP TRIGGER reject_generation_debit")

# Deleting a user must cascade-delete their reservations.
db.execute(
    "INSERT INTO users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)",
    ("u2", "second@example.com", "hash", "salt"),
)
db.execute("""
    INSERT INTO generation_reservations (id, user_id, source, usage_date, status)
    VALUES ('cascade-test', 'u2', 'free', '2026-12-03', 'reserved')
""")
db.execute("DELETE FROM users WHERE id='u2'")
assert db.execute("SELECT id FROM generation_reservations WHERE id='cascade-test'").fetchone() is None

print("✓ D1 SQLite migration smoke tests: quota cap, idempotent refund, commit guard, atomic credit rollback, cascade delete")


# Security and integrity constraints for the auth/accounting schema.
assert db.execute("PRAGMA foreign_key_check").fetchall() == []
assert db.execute("PRAGMA index_list('sessions')").fetchall()
assert db.execute("PRAGMA index_list('users')").fetchall()

# Email uniqueness is case-insensitive.
try:
    db.execute(
        "INSERT INTO users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)",
        ("u-case", "TEST@example.com", "hash", "salt"),
    )
    raise AssertionError("Expected case-insensitive email uniqueness")
except sqlite3.IntegrityError:
    pass

# Wallet balances cannot become negative.
try:
    db.execute("UPDATE wallets SET credits = -1 WHERE user_id='u1'")
    raise AssertionError("Expected non-negative wallet constraint")
except sqlite3.IntegrityError:
    pass

# Sessions must expire according to the timestamp predicate used by Worker auth.
db.execute(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    ("expired-token-hash", "u1", 100),
)
db.execute(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    ("valid-token-hash", "u1", 200),
)
assert db.execute(
    "SELECT token_hash FROM sessions WHERE expires_at > ? ORDER BY token_hash",
    (150,),
).fetchall() == [("valid-token-hash",)]

# Provider transaction references cannot be credited twice.
db.execute("""
    INSERT INTO orders (id, user_id, provider, provider_reference, amount_minor, currency, credits)
    VALUES ('order-1', 'u1', 'test-provider', 'txn-unique', 100, 'EUR', 5)
""")
try:
    db.execute("""
        INSERT INTO orders (id, user_id, provider, provider_reference, amount_minor, currency, credits)
        VALUES ('order-2', 'u1', 'test-provider', 'txn-unique', 100, 'EUR', 5)
    """)
    raise AssertionError("Expected unique provider transaction reference")
except sqlite3.IntegrityError:
    pass

# Reservation metadata cannot be changed after creation, and terminal rows cannot transition again.
try:
    db.execute("""
        UPDATE generation_reservations SET usage_date='2099-01-01'
        WHERE id='free-1'
    """)
    raise AssertionError("Expected immutable reservation metadata")
except sqlite3.IntegrityError:
    pass

print("✓ auth/accounting constraints: FK integrity, case-insensitive email, non-negative wallets, expiry predicate, unique provider reference, immutable reservations")


# Re-applying both migration files must be safe and must not duplicate schema objects.
db.executescript((root / "migrations/0001_initial_schema.sql").read_text())
db.executescript((root / "migrations/0002_idempotent_generation_reservations.sql").read_text())
assert db.execute(
    "SELECT COUNT(*) FROM generation_reservations WHERE id='free-1'"
).fetchone() == (1,)
assert db.execute(
    "SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'generation_reservation_%'"
).fetchone() == (4,)

# The existing-database preflight must remain read-only.
preflight = (root / "scripts/preflight-existing-d1.sql").read_text()
import re
# Ignore SQL comments so the assertion checks executable statements, not the
# explanatory safety note that names forbidden write operations.
preflight_sql = re.sub(r"--.*?$", "", preflight, flags=re.MULTILINE)
write_statements = re.findall(
    r"\b(CREATE|ALTER|INSERT|UPDATE|DELETE|DROP|REPLACE)\b",
    preflight_sql,
    flags=re.IGNORECASE,
)
assert not write_statements, f"Preflight must be read-only, found: {write_statements}"
assert "PRAGMA foreign_key_check" in preflight
print("✓ email verification schema preserves legacy users and leaves new accounts unverified")
print("✓ migrations are re-runnable and existing-D1 preflight is read-only (0003 is one-time)")
