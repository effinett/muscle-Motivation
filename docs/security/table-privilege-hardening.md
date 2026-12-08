# Security hardening workstream: client-role table privileges (TRUNCATE / TRIGGER)

Status 2026-12-08: **assessment complete, proposal drafted, nothing changed in production.** Found
during the nutrition database validation (`docs/cloud-database-validation-2026-12-07.md` §8).
Owner direction (2026-12-07): record as a hardening workstream, assess real exposure, recommend
narrowly scoped changes, do not change production permissions.

## What MM1 grants today (read-only metadata, `BEGIN READ ONLY … ROLLBACK`)

- `public` has **28 tables; all 28 have RLS enabled.**
- `anon` and `authenticated` hold `TRUNCATE` on **25/28** tables and `TRIGGER` on 25 (`anon`) / 26
  (`authenticated`), plus `REFERENCES` and (PostgreSQL 17) `MAINTAIN`. Already narrowed:
  `leads` (anon INSERT only), `usda_search_cache` (service role only, no policies),
  `user_exercise_progressions` (authenticated keeps only `TRIGGER` among these).
- **Root cause:** `public` default ACLs for both `postgres` and `supabase_admin` grant
  `arwdDxtm` (all table privileges) to `anon`, `authenticated` and `service_role`, so every new
  table inherits `TRUNCATE`/`TRIGGER`/`REFERENCES`/`MAINTAIN` unless a migration revokes them.

## Actual exposure

| Path | Can it use TRUNCATE/TRIGGER? |
| --- | --- |
| Data API (PostgREST) as `anon`/`authenticated` | **No.** PostgREST only issues SELECT/INSERT/UPDATE/DELETE (and RPC). |
| GraphQL | **No.** `pg_graphql` is not installed (extensions: pg_stat_statements, pgcrypto, plpgsql, supabase_vault, uuid-ossp). |
| Direct SQL login as `anon`/`authenticated` | **No.** Both are `NOLOGIN`; only `authenticator` logs in (`statement_timeout=8s`, `safeupdate`, `supautils`). |
| RPC functions | **None today.** Only 2 `public` functions are executable by `authenticated`; no function executable by `anon`/`authenticated` contains `TRUNCATE` or dynamic `EXECUTE`. |

Conclusion: **no current exploitable path**. The risk is latent: `TRUNCATE` bypasses RLS, and
`TRIGGER` lets a role attach triggers, so a future `SECURITY INVOKER` function with dynamic SQL,
an extension that exposes raw SQL, or a leaked direct connection as these roles would turn these
grants into whole-table deletion or code execution in a user's transaction. Severity: low now,
defense-in-depth.

## Recommendation (narrow)

Draft: `docs/security/proposed-table-privilege-hardening.sql` (not a migration; not applied).

1. `REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated;`
2. `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE … ON TABLES FROM anon, authenticated;`
   so new tables stop inheriting them. `supabase_admin`'s default ACL cannot be changed by
   `postgres` on hosted Supabase; re-run the assessment after platform changes.
3. Leave every SELECT/INSERT/UPDATE/DELETE grant, every RLS policy and `service_role` unchanged in
   this step. (Separately worth reviewing later: `anon` holds table-level DML on user tables and
   relies on RLS alone; narrowing that is a larger, per-table change and out of scope here.)

## Evidence that the change is safe for the app (disposable database only)

`benchmarks/nutrition-db/hardening-test.sql` applies statement 1 verbatim and statement 2 for the
test owner role, then fails loudly unless `anon`/`authenticated` lack TRUNCATE/TRIGGER/REFERENCES
on the four nutrition tables **and** on a newly created probe table, while keeping full CRUD.
With it applied, the full nutrition persistence + RLS suite (`run.js`, real `nutrition.js` code,
#187 head `b1ec3b5`) passes **16/16** (PostgreSQL 16.15; `MAINTAIN` omitted there because it is
17-only). Foreign keys, upserts, RLS denials and rollback all behave the same. Rerun on 17.6
(with `MAINTAIN`) before any production proposal.

## Next steps (each needs explicit approval)
1. Rerun the probe and suite on PostgreSQL 17.6 with the exact draft (including `MAINTAIN`).
2. Extend the probe to the other 21 tables' client paths (workouts, programs, purchases, profiles…)
   before applying to all of `public`.
3. Only then: a tracked migration via `apply_migration`, with the assessment query re-run before
   and after.

The assessment queries are reproducible read-only: `has_table_privilege(role, table, priv)` over
`pg_class` in `public`, `pg_default_acl`, `pg_roles`, `pg_auth_members`, and a `pg_proc` scan for
`TRUNCATE`/dynamic `EXECUTE` in functions executable by the client roles.
