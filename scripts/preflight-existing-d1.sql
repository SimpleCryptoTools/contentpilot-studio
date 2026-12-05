-- READ-ONLY preflight for an EXISTING D1 database.
-- This file contains metadata inspection only: no CREATE/ALTER/INSERT/UPDATE/DELETE.
-- Run before considering migrations/0001, 0002, or the one-time 0003. Review output privately.

SELECT name, type, sql
FROM sqlite_master
WHERE type IN ('table', 'index', 'trigger')
  AND name NOT LIKE 'sqlite_%'
ORDER BY type, name;

PRAGMA table_info(users);
PRAGMA table_info(sessions);
PRAGMA table_info(wallets);
PRAGMA table_info(orders);
PRAGMA table_info(credit_ledger);
PRAGMA table_info(usage_daily);
PRAGMA table_info(auth_rate_limits);
PRAGMA table_info(auth_action_tokens);
PRAGMA table_info(generation_reservations);

PRAGMA foreign_key_list(sessions);
PRAGMA foreign_key_list(wallets);
PRAGMA foreign_key_list(orders);
PRAGMA foreign_key_list(credit_ledger);
PRAGMA foreign_key_list(usage_daily);
PRAGMA foreign_key_list(generation_reservations);
PRAGMA foreign_key_list(auth_action_tokens);

PRAGMA foreign_key_check;
