-- security_legacy_reverify  (PENDING — NOT APPROVED, NOT APPLIED. CUSTOMER-IMPACTING.)
-- Security remediation PR A, audit finding X-1. Owner approval is required for this file on its own.
--
-- WHAT IT DOES: marks selected LEGACY email/password accounts as "email not confirmed" again, so
-- Supabase's own pre-account-takeover defence applies to them:
--   • a first Google sign-in with that address strips the old password identity instead of
--     linking to it (supabase/auth internal/api/external.go: RemoveUnconfirmedIdentities runs
--     only when the user is NOT confirmed);
--   • a password sign-in returns email_not_confirmed, which auth.html (PR A) answers with the
--     "confirm your email" panel and a resend button — the owner of the mailbox confirms in one tap.
-- It deletes nothing, unlinks nothing, touches no purchase or profile, and signs nobody out
-- (existing sessions keep refreshing). Every changed value is snapshotted for the recovery file.
--
-- PRECONDITIONS (all required, in this order):
--   1. Custom SMTP configured and a test confirmation email received.
--   2. PR A deployed (auth.html shows the resend panel on email_not_confirmed).
--   3. "Confirm email" switched ON and verified (GET /auth/v1/settings → mailer_autoconfirm:false).
--   4. security_legacy_account_review.sql run; counts reviewed; owner chose SCOPE below.
--
-- SCOPE (owner decision): 'inactive' = email-only accounts with no purchase and onboarding not
-- complete (lowest customer friction; covers dormant planted registrations). 'all' = every legacy
-- email-only account (complete coverage; every password customer confirms once at next sign-in).
-- Edit v_scope and v_cutover below before running. One DO statement; aborts on any surprise.
DO $sec$
DECLARE
  v_scope   text        := 'inactive';                              -- 'inactive' | 'all'
  v_cutover timestamptz := timestamptz '2099-01-01 00:00:00+00';    -- ← moment Confirm email went ON
  v_n int;
BEGIN
  IF v_scope NOT IN ('inactive', 'all') THEN RAISE EXCEPTION 'reverify aborted: v_scope must be inactive or all.'; END IF;
  IF v_cutover > now() THEN RAISE EXCEPTION 'reverify aborted: set v_cutover to the real cutover time.'; END IF;

  CREATE SCHEMA IF NOT EXISTS security_ops;
  REVOKE ALL ON SCHEMA security_ops FROM PUBLIC, anon, authenticated;
  CREATE TABLE IF NOT EXISTS security_ops.reverify_2026_12 (
    user_id uuid PRIMARY KEY,
    email_confirmed_at timestamptz NOT NULL,
    scope text NOT NULL,
    captured_at timestamptz NOT NULL DEFAULT now()
  );
  REVOKE ALL ON security_ops.reverify_2026_12 FROM PUBLIC, anon, authenticated;

  INSERT INTO security_ops.reverify_2026_12 (user_id, email_confirmed_at, scope)
  SELECT u.id, u.email_confirmed_at, v_scope
    FROM auth.users u
   WHERE u.created_at < v_cutover
     AND u.email_confirmed_at IS NOT NULL
     AND coalesce(u.is_sso_user, false) = false
     AND EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id = u.id AND i.provider = 'email')
     AND NOT EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id = u.id AND i.provider <> 'email')
     AND (v_scope = 'all' OR (
           NOT EXISTS (SELECT 1 FROM public.purchases p WHERE p.user_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = u.id AND pr.onboarding_complete)))
  ON CONFLICT (user_id) DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  UPDATE auth.users u SET email_confirmed_at = NULL
    FROM security_ops.reverify_2026_12 r
   WHERE r.user_id = u.id AND u.email_confirmed_at IS NOT NULL;

  RAISE NOTICE 'reverify: % account(s) marked unconfirmed (scope %). Snapshot: security_ops.reverify_2026_12.', v_n, v_scope;
END $sec$;
