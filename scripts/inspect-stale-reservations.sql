-- Read-only operational diagnostic for reservations left in "reserved".
-- This query does not refund, commit, or otherwise modify any accounting.
-- Review each row against Worker execution logs before taking manual action.
SELECT
  id AS reservation_id,
  user_id,
  source,
  usage_date,
  created_at,
  updated_at,
  CAST(unixepoch() - created_at AS INTEGER) AS age_seconds
FROM generation_reservations
WHERE status = 'reserved'
  AND created_at < unixepoch() - 900
ORDER BY created_at ASC;
