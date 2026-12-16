-- security_legacy_reverify  (PENDING — NOT APPROVED, NOT APPLIED. CUSTOMER-IMPACTING.)
-- Security remediation PR A, audit finding X-1. Owner approval is required for this file on its own.
--
-- Retire the password and all refreshable sessions for each selected pre-cutover account.
-- Preserve its registration and confirmation timestamp. A confirmed registration cannot
-- acquire a replacement password via ordinary signup. The mailbox owner uses Forgot Password
-- or verified Google sign-in. A confirmation resend cannot reactivate the old password.
-- Issued bearer tokens can remain usable until expiry at services that validate only the JWT.
--
-- Owner sequence: verify Confirm email is ON, SMTP delivers a recovery email, and the
-- reset link opens the deployed reset page. Review the counts and notify affected users.
-- Run during an auth maintenance window, with in-flight logins/refreshes drained. Allow the
-- configured JWT lifetime before considering old bearer access expired.
-- 'inactive' selects email-only accounts without purchases or completed onboarding.
-- 'all' selects all legacy email-only accounts. Edit the scope and actual cutover below.
-- Password hashes and session credentials are never backed up. Recovery requires mailbox access.
DO $sec$
DECLARE
  v_scope   text        := 'inactive';                              -- 'inactive' | 'all'
  v_cutover timestamptz := timestamptz '2099-01-01 00:00:00+00';    -- ← moment Confirm email went ON
  v_ids uuid[];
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

  WITH captured AS (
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
    ON CONFLICT (user_id) DO NOTHING
    RETURNING user_id
  )
  SELECT array_agg(user_id) INTO v_ids FROM captured;

  UPDATE auth.users SET encrypted_password = NULL
   WHERE id = ANY(v_ids);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  -- Include legacy tokens without a session FK. The auth schema stores user_id as text here.
  DELETE FROM auth.refresh_tokens WHERE user_id = ANY(v_ids::text[]);
  DELETE FROM auth.sessions WHERE user_id = ANY(v_ids);

  RAISE NOTICE 'reverify: % account(s) require mailbox recovery (scope %).', v_n, v_scope;
END $sec$;
