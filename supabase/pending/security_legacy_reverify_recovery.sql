-- Read-only recovery status for the legacy credential retirement.
-- Direct the affected customer to Forgot Password on auth.html. Their verified mailbox
-- link opens reset-password.html. Verified Google sign-in is also available.
-- Keep the ledger for retry protection. Passwords and revoked sessions cannot be restored.
SELECT count(*) AS captured_accounts,
       count(*) FILTER (WHERE coalesce(u.encrypted_password, '') = '') AS without_password
  FROM security_ops.reverify_2026_12 r
  JOIN auth.users u ON u.id = r.user_id;
