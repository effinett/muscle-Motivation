-- security_legacy_reverify_recovery  (PENDING — RECOVERY for security_legacy_reverify.sql.)
-- Never run automatically; owner approval only. Restores the exact email_confirmed_at values
-- snapshotted before the reverify, for every account that has not confirmed since. Accounts
-- that already re-confirmed keep their new timestamp. Writes nothing else. One DO statement.
DO $rec$
DECLARE v_n int;
BEGIN
  IF to_regclass('security_ops.reverify_2026_12') IS NULL THEN
    RAISE NOTICE 'reverify recovery: no snapshot table. No change.'; RETURN;
  END IF;
  UPDATE auth.users u SET email_confirmed_at = r.email_confirmed_at
    FROM security_ops.reverify_2026_12 r
   WHERE r.user_id = u.id AND u.email_confirmed_at IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'reverify recovery: % account(s) restored.', v_n;
END $rec$;
