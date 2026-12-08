-- DRAFT — NOT APPLIED, NOT A MIGRATION. Security-hardening proposal for owner review.
-- Context: docs/security/table-privilege-hardening.md (read-only assessment, 2026-12-08).
--
-- Removes table privileges the Data API never uses from the client roles. PostgREST only
-- issues SELECT/INSERT/UPDATE/DELETE; foreign-key checks and trigger execution do not need
-- the caller to hold REFERENCES or TRIGGER. RLS and every SELECT/INSERT/UPDATE/DELETE grant
-- stay exactly as they are. service_role is intentionally untouched in this step.
-- Target: PostgreSQL 17 (MAINTAIN exists from 17). Apply only via a tracked migration
-- (apply_migration) after review and explicit approval.

BEGIN;

-- 1. Existing tables in public (25 of 28 currently grant these to anon/authenticated).
REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- 2. Future tables created by postgres in public (default ACL currently grants arwdDxtm).
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLES FROM anon, authenticated;

-- 3. Default ACLs owned by supabase_admin (same arwdDxtm) cannot be altered by postgres on
--    hosted Supabase; tables created by supabase_admin (platform-managed) are rare in
--    public. Re-run the assessment query after any platform change instead.

COMMIT;
