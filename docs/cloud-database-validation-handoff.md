# Claude Code Cloud handoff: isolated Adaptive Programs and nutrition validation

> **Update 2026-12-08 (Claude, Cloud) — partly executed; see `docs/cloud-database-validation-2026-12-07.md` and draft #186.**
> - **Nutrition:** isolated persistence + RLS run done on PostgreSQL 16 (16/16, 121 assertions); MM1 metadata parity exact. Serving-edit bug fixed in draft #187 (into #185's branch). TRUNCATE/TRIGGER grants assessed (`docs/security/table-privilege-hardening.md`); no production change.
> - **Phase 5:** payload hashes still match the pins below. The runner's catalog restore is now fatal and uses a reviewed test-only pre-restore step (`benchmarks/phase5-catalog/`); mechanics verified on 16. The 17.6 run is **not executed**.
> - **Owner decisions 2026-12-07/08:** connector-based read-only catalog export of `public.exercises` approved, but **only after an approved private storage location exists**; the Mac mini is **not** to be used (fully cloud workflow; Mac-dependent work deferred); PostgreSQL 17.6 approved for a disposable environment only — Effi chose a **new cloud session with package installs** (`benchmarks/phase5-catalog/provision-pg17.6.sh`). No export has been performed.
> - **Open gates:** (1) owner approval of an encrypted private cloud store reachable by Claude and Codex; (2) the 17.6 session; (3) then export → `build-d8.sh` → `test-phase5-access.sh` → nutrition rerun on 17.6.

Status 2026-12-07: **prepared, not executed**. This is a task handoff, not permission to export, migrate, merge, deploy, publish, activate or spend. Effi approved the Phase 4 programming candidate at `7350b1b843d9024224abea9c4526df64a85ba05d`, including its documented trade-offs. Preserve that decision unless later validation demonstrates a material deficiency. It is not approval of the generated p5_4 or any production operation.

## First: establish boundaries and inputs

1. Read `AGENTS.md`, `docs/ROADMAP.md`, `docs/adaptive-programs-phase5-disposable-validation.md`, `docs/adaptive-programs-reference-fixture-recovery.md`, and the current #182 and #185 PRs and reviews. Record the exact PR heads and ensure they are the intended versions. #185 is the combined #159 + corrections integration; do not merge #159 separately.
2. Use an isolated disposable Linux VM/container with **no production credentials, customer data, network connection to production or shared PostgreSQL cluster**. The Phase 5 harness destroys and recreates `p5test` and changes cluster roles. Its socket and port `/tmp:5433` are hardcoded: abort if occupied, never reuse an existing service. A separate database in this same isolated cluster may be used for nutrition, but do not let either harness overwrite the other's evidence.
3. Check Node 24, Bash, GNU `sha256sum`, and PostgreSQL **17.6** server/client commands `initdb`, `pg_ctl`, `psql`, `createdb`, `dropdb`, `pg_dump`. Use a non-root user able to start a socket-only server, create roles/databases and `SET LOCAL ROLE`; no `~/.psqlrc`, service files or inherited connection variables. PostgreSQL 17.6 matters because guards compare PostgreSQL-normalized expressions. No package installs or paid resources without their own authorization. Claude Code Cloud's installed version and privileges are **not verified**; check them, and report a blocker if absent.
4. The catalog fixture is not in this checkout. First recover and independently verify the previous `d8` fixture and manifest if available. Otherwise a one-time read-only export of **only `public.exercises` schema and rows** from verified Supabase MM1 needs Effi's separate explicit approval naming source and private destination. No such export is approved or performed as of this handoff. Do not use production as a test database.

## Catalog fixture and exact export scope

The runner needs the exact, customer-free exercise schema and 177 full rows in database `d8`. A checked-in JS projection or the older 170-row source is not equivalent. Historical release-2 facts are **177 rows**, 59 with `equipment='Bodyweight'`, and ordered ID MD5 `5b195d9cc61eb986463bacab928227c8`. The complete historical row digest and schema fingerprint were not recovered. These facts do not establish current MM1 identity or contents, and count alone is insufficient.

Before requesting export approval, an authorized operator must confirm the MM1 project reference, hostname and database out of band; ordered live column names, types, defaults, comments, generated expressions and contents are shared catalog only; catalog version and differences from the historical release; role access, RLS visibility, snapshot/metadata permissions and compatible client; and the actual private, encrypted destination, owner and access controls. The reference-export runbook lists the **expected, unverified** columns and the procedure. Stop for unexpected or customer-specific fields, incomplete RLS visibility, a changed catalog without acceptance as a new reference, or uncertainty about identity. Do not widen scope to other tables.

The approved operator must use a read-only TLS-protected direct/session connection, a repeatable-read read-only exported snapshot, and table-limited `pg_dump` operations for both full and schema-only files while the snapshot transaction remains open. Compute the exact ordered ID and full-row digests, row and bodyweight counts, schema-only and full artifact SHA-256; inspect dump statements and dependencies. The detailed commands, including snapshot imports and UTC/C collation requirements, are in `docs/adaptive-programs-reference-fixture-recovery.md`. The manifest must include non-secret source identity, approver/time, reference release/commit, complete column inventory, versions, count, exact digest SQL and full results, artifact names and hashes, customer-data/dependency review and reviewer. Securely preserve catalog and independently reviewed manifest in an approved durable private location accessible to both tools via an approved private transfer; an ephemeral Cloud VM alone is not durable. No credentials or customer rows in artifacts, logs or Git. Inspect artifacts before restoring; any test-only dependency shims require separate review and are not a reason to expand the export.

## Pinned Phase 5 payload

These SHA-256 values are from the files at approved programming commit `7350b1b843d9024224abea9c4526df64a85ba05d`. Recalculate at the actual #182 head. If any differ, stop and determine whether the intended candidate has changed; never substitute an earlier result. Each migration/recovery remains separately gated for any production use.

| File under `supabase/pending/` | SHA-256 |
| --- | --- |
| `phase_439h_p5_1_program_routine_variants.sql` | `7d4feb78575a8ec1c32e9328e5c5459743c5b450f23a78532b0b6fadd444434a` |
| `phase_439h_p5_1_program_routine_variants_recovery.sql` | `ef2b86286381bab67dac8f5f2cfbd679c5d8ef3c2691072b0d00ebf871c4169d` |
| `phase_439h_p5_2_profiles_equipment.sql` | `99a31f29058c4287b0fe954ca5de9760536b50627700841a509a3a9879489d10` |
| `phase_439h_p5_2_profiles_equipment_recovery.sql` | `e7c6b0e3be38a6aa098a0011ce34d843285d2a3ea8b3d617124522d3c2ede197` |
| `phase_439h_p5_3_routine_read_policy.sql` | `a7489f1fa725e48f9c4e9c927a5a25654c70e8c212e27209a159396b5c761734` |
| `phase_439h_p5_3_routine_read_policy_recovery.sql` | `b0e1fdbb22956fe8d15a2683e1e67eb4bbf7ec5028261787f448260e47a115aa` |
| `phase_439h_p5_4_muscle_gain_home_variants.sql` | `1b5bfc1325df176afe33e5b236da9adb464be95de9d81c2a04225050ff1e5b35` |
| `phase_439h_p5_4_muscle_gain_home_variants_recovery.sql` | `5e16c38b7a4e1f8b85a022167a179ee3f65247c21294c80f3871a3dc4c6d8dc4` |

Follow `docs/adaptive-programs-phase5-disposable-validation.md` exactly to create and verify the dedicated socket-only 17.6 cluster, inspect and restore the authorized catalog to `d8`, and compare row and schema fingerprints to the reviewed manifest. A mismatch or absent manifest blocks the run. Then, in the #182 checkout:

```sh
git rev-parse HEAD
node --version
(cd supabase/pending && sha256sum phase_439h_p5_*.sql)
node --test phase5-storage.test.js
set -o pipefail
bash benchmarks/test-phase5-access.sh 2>&1 | tee /tmp/mm-phase5-access.log
```

Require successful exit **and** `ALL CHECKS PASSED`, no `FAIL`, plus matching hashes. Save sanitized log, command status, server version, source manifest and commit. This tests synthetic-user PostgreSQL RLS and recovery semantics with an `auth.uid()` stub; it does not establish actual Supabase Auth/PostgREST behavior, production-policy parity, Phase 6 client integration, or authorization to apply migrations. An old 94/94 report does not certify this payload.

## #159 + #185 nutrition database validation

At this checkpoint the combined #185 head was `c42a5f051e146c391a6e3b903543e42c9d1c54e0`; `origin/main` in that checkout was `1f3e19354390c1c0a3c6ef29b98b7c93297726de`. Recheck both on GitHub and rerun on the **final** combined head if changed. Review `docs/food-label-validation-2026-12-06.md`, the food-quarantine and regression tests, and the final independent review. Repository schema is evidence, not proof of current deployment: it describes text `source` in `food_logs` and `user_food_favorites`, JSON `saved_meals.items`, and no source-value check on those tables. The current deployed columns, constraints, indexes, grants, RLS policies, non-internal triggers and trigger functions remain unverified. The catalog-only export does **not** authorize exporting nutrition rows or schema.

An authorized operator should confirm the current production metadata **read-only**, subject to existing access controls and authorization, without selecting customer rows or executing writes. Inspect `information_schema.columns`, `pg_constraint`/`pg_get_constraintdef`, `pg_indexes`, `pg_class.relrowsecurity` and `relforcerowsecurity`, `pg_policies`, `information_schema.role_table_grants`, and `pg_trigger`/`pg_get_triggerdef` plus `pg_proc`/`pg_get_functiondef` for non-internal triggers on `public.food_logs`, `public.user_food_favorites`, `public.saved_meals`, and `public.foods`. Include default values, nullability, foreign keys and `source` checks; verify whether any trigger rewrites provenance or macros. Record sanitized schema-only facts and differences from the checked-in snapshot, not credentials or customer data. If live metadata cannot be confirmed, label the isolated results as based on the checked-in schema and leave deployment equivalence open.

Specifically compare `food_logs.source` (text, not null, default `manual` in the checked-in snapshot), `usda_fdc_id`, `gtin_upc`, `raw_source_data` and serving fields; `user_food_favorites.source`, `fdc_id`, `gtin_upc`, `raw_food` and `food_key`; `saved_meals.items`; and the absence of GTIN on `foods`. Confirm the actual unique constraints/indexes used for `(user_id,name)` on foods and saved meals and `(user_id,food_key)` on favorites, including whether a conflict target is plain rather than partial. These are checks to perform, not claims about MM1.

Create a separate synthetic-only test database in the disposable cluster using reviewed schema, policies, grants, trigger definitions and only the minimum test-only Auth stubs needed. Do not assert live equivalence for absent or unverified objects. Under a **non-owner** authenticated role and synthetic user identities, exercise actual insert, select, update and replay paths, checking database results and errors rather than only JavaScript mocks:

- OFF source and GTIN survive a food log insert and historical-log edit, including save/reopen; permitted own-user operations succeed and another user's reads and writes fail under RLS.
- Favorite creation/reuse and saved-meal items/replay preserve source, GTIN, serving identity and macros; quarantined known identities cannot be reintroduced via recents, favorites, quick-add or saved meals. A mixed saved meal retains good items while skipping only quarantined items. New OFF entries must not create identity-free `foods` definitions, and log-based recents/favorites remain usable.
- Legitimate USDA and manually entered foods continue to save and replay. Confirm actual `source='off'` acceptance and that no trigger or constraint silently changes its provenance. Exercise missing-quarantine-module failure behavior and the historical entries with and without retained GTIN; do not claim detection where identity was never stored.
- Test logged and saved values as snapshots; cross-user read/update/delete denial and spoofed-user insert denial on all four tables; anonymous denial where appropriate; FK/check failures; and transaction rollback/error handling. Capture each assertion, identity/role, expected and actual outcome without real personal data. Never test with an owner, `BYPASSRLS` or service role as evidence of RLS enforcement. Exercise real application persistence or a faithful integration: SQL RLS checks alone cannot establish client-side quarantine behavior.

Run `node --test food-quarantine.test.js pr159-regressions.test.js panel.test.js off-search.test.js usda-barcode.test.js usda-search.test.js` and `npm run verify` in a clean, no-secret final #185 checkout. These tests complement, but do not replace, real authenticated database writes and browser/PostgREST integration where available. If no isolated Supabase Auth/PostgREST is available, explicitly record that boundary rather than claiming end-to-end validation. Existing label checks use constructed source-backed panels rather than physical labels/full provider responses; missing alcohol is a bounded plausibility heuristic, older identity-free records cannot be reconstructed reliably, and community foods use log-based recents/favorites rather than `foods` quick-add chips.

## Completion evidence and next gates

Report exact PR heads and base, approvals, VM/tool versions and isolation checks, catalog provenance and manifest fingerprints, all migration hashes, test commands and exit statuses, synthetic RLS/trigger cases, schema parity differences, failures and limitations. Preserve sanitized reproducible logs and scripts with the handoff and seek a fresh independent review of the final combined nutrition commit. Update the roadmap and #179 checkpoint. Do not claim Phase 5 or nutrition validation complete until the respective evidence exists. No success authorizes production export, migration, merge, activation, publication, deployment or spending.
