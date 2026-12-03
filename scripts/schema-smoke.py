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
print("✓ D1 SQLite migration smoke tests: free limit, idempotent refund, commit guard, credit debit/refund")
