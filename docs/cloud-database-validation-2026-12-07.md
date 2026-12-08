# Cloud database validation record — 2026-12-07 (Claude Code Cloud)

Status (updated 2026-12-08): **nutrition isolated validation executed (PostgreSQL 16, see boundaries);
serving-edit fix in draft #187; Phase 5 restore step implemented; Phase 5 17.6 run blocked** on an approved
private cloud store for the fixture and a 17.6 session (§7). Handoff:
`docs/cloud-database-validation-handoff.md`. Nothing here authorizes an export, migration, merge,
deployment, publication, activation or spending. No production write was made; every MM1 query was
metadata/fingerprint-only inside `BEGIN READ ONLY … ROLLBACK`.

## 1. Pinned inputs (rechecked on GitHub 2026-12-08 01:10 UTC)

| Item | Value |
| --- | --- |
| #182 head (`fix/rev4-hamstring-coverage` → `feat/adaptive-rev4-default`) | `6ddf7bd7965264fd5516709793e824b32591d575` (draft) |
| Approved programming commit (ancestor of #182) | `7350b1b843d9024224abea9c4526df64a85ba05d` |
| #185 head (`test/pr159-food-plausibility` → `main`) | `c42a5f051e146c391a6e3b903543e42c9d1c54e0` (draft) — unchanged from the handoff |
| `origin/main` | `1f3e19354390c1c0a3c6ef29b98b7c93297726de` — unchanged |
| #179 head | `dfb30f3` (draft, docs) |
| #159 | open, not merged; not merged separately (per instruction) |

All eight `supabase/pending/phase_439h_p5_*.sql` SHA-256 values at `6ddf7bd` **equal** the handoff's
pinned values (no candidate drift); `git diff 7350b1b 6ddf7bd -- supabase/` is empty.

## 2. Environment verification (this Cloud VM)

| Requirement | Result |
| --- | --- |
| Node 24 | `/opt/node24/bin/node` v24.22.3 present (default `node` on PATH is v22 — use the explicit path) |
| Bash / GNU `sha256sum` | bash 5.2.21, coreutils 9.4 |
| PostgreSQL **17.6** server + client | **Absent.** Only PostgreSQL **16.15** (`/usr/lib/postgresql/16/bin`). Package installs are blocked by this account's network setting, so 17.6 cannot be obtained here. **Blocker for the Phase 5 run** (`pg_get_expr` output is version-sensitive). |
| Non-root OS user | Session runs as root; the unprivileged `ubuntu` account was used for every cluster (initdb/pg_ctl/socket). Works. |
| Isolation | Socket-only (`listen_addresses=''`), private 0700 socket dir, port 5434; `/tmp:5433` free and untouched; no `~/.psqlrc`, no PG* connection variables; no production credentials in the VM. |
| Disposable cluster creation | Verified (created, used, stopped twice from scratch). |
| Supabase MM1 read access | Verified via the Supabase connector: ref `igzvphmhyrdjjvzbxnuh`, host `db.igzvphmhyrdjjvzbxnuh.supabase.co`, db `postgres`, `PostgreSQL 17.6 … aarch64`, `transaction_read_only=on` honoured. **Caveat:** the connector session role is `postgres` (not superuser, but `BYPASSRLS`), i.e. not a least-privilege read-only role; reads were limited to catalog metadata and fingerprints by construction. |

## 3. Previous `d8` fixture recovery

Not recoverable from any location reachable here: this Cloud VM is fresh (the earlier session's VM
was reclaimed), the repository has no dump/manifest, and the proposed local destination
`~/muscle-Motivation/.private-fixtures/` does not exist on the connected Mac (directory-name listing
only; no folder access was requested). Conclusion unchanged from
`docs/adaptive-programs-reference-fixture-recovery.md`: a new, separately approved export is needed.

## 4. MM1 catalog identity (read-only, `REPEATABLE READ READ ONLY`, UTC) — for the export approval

- **Counts:** 177 rows; 59 `equipment='Bodyweight'`; 59 `is_bodyweight`; 177 `is_active`.
- **Ordered-ID MD5** (`md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C"))`):
  `5b195d9cc61eb986463bacab928227c8` — **equals** the historical release-2 value.
- **Full-row MD5** (`md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))`):
  `974c6fb21ff8d6ba0631aaa580d39a96`. Without `updated_at`: `e9a02a1c64be6ba7b0b10deeb71ed567`.
  No historical 177-row full-row digest exists to compare (only the 170-row pre-state `4720d0db…`), so
  if accepted this becomes the new reference value, not a proof of byte identity with the lost `d8`.
- **Catalog version:** latest `created_at` and `updated_at` are both `2026-12-05 23:13:36.231385+00`,
  the release-2 migration `20261205231336`; no catalog change since release 2.
- **Columns (20, ordered; attnum 4 is a dropped column):** `id uuid NOT NULL default gen_random_uuid()`,
  `name text NOT NULL`, `category text NOT NULL`, `equipment text NOT NULL`, `created_at timestamptz default now()`,
  `aliases text[] default '{}'`, `primary_muscle text NOT NULL`, `secondary_muscles text[] default '{}'`,
  `movement_pattern`, `force_type`, `difficulty` (text), `is_bodyweight bool default false`,
  `is_unilateral bool default false`, `default_unit text default 'lb'`, `tracking_type text default 'weight_reps'`,
  `instructions`, `tips` (text), `is_active bool default true`, `updated_at timestamptz default now()`,
  `is_assisted bool NOT NULL default false`. No generated columns, no column or table comments.
  Matches the runbook's expected list exactly; **no user id or customer-specific column**.
- **Content screen:** 0 rows with an e-mail, URL or phone-number pattern in `instructions`/`tips`;
  categories and equipment values are catalog vocabularies only.
- **Constraints / indexes:** `exercises_pkey (id)`, `exercises_name_key UNIQUE (name)`.
- **RLS:** enabled, not forced; one policy `exercises_select` FOR SELECT TO public USING
  `(( SELECT auth.role() AS role) = 'authenticated'::text)`.
- **Trigger:** `exercises_set_updated_at BEFORE UPDATE … EXECUTE FUNCTION set_updated_at()`
  (`search_path ''`, sets `new.updated_at = now()`).
- **Inbound FKs (not part of a `-t public.exercises` dump):** `workout_exercises`, `personal_records`,
  `user_exercise_favorites`, `user_exercise_progressions` (×2).
- **Grants:** `anon`, `authenticated`, `service_role`, `postgres` hold all table privileges (Supabase
  defaults); see §8.

**Restore dependency (from inspection, not executed):** a runbook-faithful dump contains the trigger
(needs `public.set_updated_at()`) and the policy (needs schema `auth` and `auth.role()`).
`benchmarks/test-phase5-access.sh` restores the dump into a fresh `p5test` *before* loading
`phase5-test-schema.sql`, and that schema defines `auth.uid()` and `set_updated_at()` but **not**
`auth.role()`. With `ON_ERROR_STOP=1` the restore is expected to stop at the first post-data
dependency after rows and keys load, silently omitting the catalog's trigger, RLS flag and policy.
This needs a reviewed decision (a test-only pre-restore shim, or an explicit acceptance) before the
run — it is not a reason to widen the export.

## 5. Nutrition (#185) validation

### 5.1 Live metadata (read-only) vs. checked-in schema vs. isolated database
`benchmarks/nutrition-db/metadata-fingerprint.sql` produces an MD5 of the canonical JSONB per
table × {columns+defaults+nullability, constraints, indexes, RLS flags, policies, grants, user
triggers}. **MM1 and the isolated database are identical: overall `104e77ea49741dfc2799fd8a75882230`,
29/29 section fingerprints equal** (`evidence/2026-12-07/meta-fp-*.json`). Facts confirmed live:
- `food_logs.source text NOT NULL DEFAULT 'manual'`; `usda_fdc_id`, `gtin_upc`, `raw_source_data jsonb`,
  serving fields present; `user_food_favorites.source/fdc_id bigint/gtin_upc/raw_food/food_key`;
  `saved_meals.items jsonb NOT NULL`; **no GTIN column on `foods`**.
- **No `source` CHECK constraint** on any of the four tables; **no user triggers** on any of them, so
  nothing can rewrite provenance or macros.
- Conflict targets used by the client are **plain**: `foods_user_name_uidx (user_id,name)` (unique
  index), `saved_meals_user_name_key`, `user_food_favorites_user_id_food_key_key`. The partial
  `foods_user_source_fdc_uidx` is never used as an `ON CONFLICT` target (the client selects then writes;
  a bare target fails with `42P10`, tested).
- RLS enabled (not forced) with own-row policies `auth.uid() = user_id` for all four verbs on all four tables.

The isolated load omits only the PostgreSQL 17-only `MAINTAIN` privilege (PG16); `information_schema`
does not report `MAINTAIN` on either side, so the grant fingerprint is unaffected.

### 5.2 Isolated authenticated persistence + RLS (`benchmarks/nutrition-db/`)
Real `nutrition.js` / `food-quarantine.js` persistence functions from the #185 checkout, executed
through `pg-shim.js` against the disposable database: login as non-superuser `authenticator`,
`SET LOCAL ROLE authenticated|anon`, synthetic JWT `sub`. Tables are owned by `mm_owner`; the test
session is verified non-owner, non-superuser, no `BYPASSRLS` (T00). Synthetic users and foods only.

**Result: 16/16 tests, 121/121 assertions, exit 0** (reproduced from scratch with `run-isolated.sh`).
Every database error observed was the intended one: `42501` ×12, `23514` ×2, `23503` ×2, `23502`,
`23505`, `42P10`; no app console errors.

| Case | What was exercised | Outcome |
| --- | --- | --- |
| T01–T02 | OFF log insert, historical edit, reopen | `source='off'`, GTIN, payload survive insert, edit and reload; `food_id` null; **no identity-free `foods` row** |
| T03–T04 | USDA and manual saves | USDA provenance kept, one `foods` row per FDC id; manual defaults to `source='manual'`; plain `(user_id,name)` upsert reuses its row; older log keeps its snapshot |
| T05 | Quarantined USDA (real entry `usda:2758986`) and quarantined GTIN (test-only entry) | Refused before any write |
| T06 | Favorites | OFF favorite created with `gtin:` key and provenance, re-upsert does not duplicate, load returns it; quarantined favorite refused with the data-issue message |
| T07 | Recents, own foods, quick-add chips | Quarantined history never offered; good community food offered (log-based); history rows untouched. Identity-free historical OFF log is **not offered** (no identity key) — not a detection |
| T08 | Saved meal snapshot → persist → replay | Items round-trip value-for-value; replay of a mixed meal logs the good items with provenance and **skips exactly** the two quarantined ones; re-save replaces items |
| T09 | Snapshots | Changing `foods`/favorite values never changes logged rows |
| T10 | Member B vs. member A, all four tables | Read 0 rows; update/delete affect 0; spoofed `user_id` insert and own-row reassignment denied `42501`; own inserts allowed |
| T11 | `anon`, all four tables | Read 0; valid-shape insert denied `42501`; update affects 0 |
| T12 | Constraints | meal CHECK `23514`, `food_id` FK `23503`, NOT NULL `23502`, unknown auth user FK `23503`, saved-meal name unique `23505`, partial-index target `42P10`; nothing written |
| T13 | Transaction | failing second statement rolls back the first |
| T14 | Provenance | `source='off'` stored verbatim; zero user triggers; no source check |
| T15 | Quarantine module missing | USDA and OFF saves refused ("checks unavailable"); manual allowed; saved-meal replay logs manual items only; own foods offer no external identity |

### 5.3 Code-level suites at the #185 head (`c42a5f0`)
- `node --test food-quarantine.test.js pr159-regressions.test.js panel.test.js off-search.test.js usda-barcode.test.js usda-search.test.js`:
  **129 tests, 115 pass, 0 fail, 14 skipped** (live-USDA cases, skipped by design without a key).
- `npm run verify` cannot complete in this VM: `npm ci` is blocked, so `@anthropic-ai/sdk` is missing
  and exactly the 4 `ai-food-parse` tests fail (3830/3848 otherwise pass). The remaining stages run
  directly: `eval:nutrition`, `bench:food:strict` (100%), `bench:exercise:strict` (241/241) all exit 0.
  **CI `verify` on `c42a5f0` is green** (2026-12-07 21:22 UTC), which is the authoritative full run.
- Same picture at #182 `6ddf7bd`: `phase5-storage.test.js` 13/13; the three later stages exit 0; same 4
  dependency-only failures (no CI `verify` runs because #182 targets a feature branch).

### 5.4 Boundaries (do not over-read these results)
- PostgreSQL **16.15**, not 17.6. Policies, constraints and RLS semantics involved here are not
  version-sensitive, but the handoff asked for the 17.6 cluster; rerun with `PGBIN` pointing at 17.6.
- `pg-shim.js` is a faithful model of the supabase-js calls nutrition.js makes, **not PostgREST**: no
  HTTP, JWT verification, schema cache, `Prefer` handling or PostgREST error translation. No Supabase
  Auth. Browser behaviour (UI flows, service worker) was not exercised.
- The GTIN quarantine cases use a **test-only** in-memory entry; the real list has one USDA entry.
- Label checks remain constructed source-backed panels; alcohol remains a bounded heuristic; older
  identity-free records cannot be reconstructed (unchanged from the handoff).

## 6. Phase 5 (#182) — not run
Blocked by (a) no approved catalog fixture and (b) no PostgreSQL 17.6 here. Pre-checks done: payload
hashes match; storage JS tests pass. No `p5test`, no `d8`, nothing applied anywhere.

## 7. Owner decisions and remaining gates (updated 2026-12-08)
Decided (2026-12-07/08):
- **Catalog export:** approved as a one-time, read-only, connector-generated export of `public.exercises`
  (schema + 177 rows), consistent snapshot, full verification against the reference above, documented
  as *not* a byte-identical `pg_dump` — **conditional on an approved private storage location first.**
- **Storage:** the Mac mini is withdrawn (fully cloud workflow). An encrypted, private cloud store reachable
  by both Claude and Codex is required; none is approved yet, so **no export has been performed.**
  Nothing is to be committed to GitHub without separate approval.
- **PostgreSQL 17.6:** approved for a disposable environment only, no paid infrastructure. This VM cannot
  provide it (only GitHub is reachable; building from the `REL_17_6` tag needs `flex`, and no flex release
  on GitHub ships a pre-generated scanner). Effi chose a **new cloud session with package installs**;
  `benchmarks/phase5-catalog/provision-pg17.6.sh` builds 17.6 there from the checksum-verified source.
- **Restore dependencies:** approved and implemented as a reviewed test-only step (§9).

Decided 2026-12-08:
- **Storage:** a dedicated **private** GitHub repository `muscle-motivation-test-fixtures` (direction
  approved), containing only approved customer-free fixtures, manifests and documentation. Effi creates it;
  bootstrap content for review: `benchmarks/fixtures-repo-bootstrap/`.
- **Vercel Sandbox: not used.** The account is verified on **Hobby** (`get_auth_user`: plan `hobby`,
  active; no billing charges recorded). Vercel's Terms limit Hobby to personal or non-commercial use, and
  Muscle Motivation is commercial (live Stripe sales), so validation work for it is not eligible there. The
  remaining Sandbox allowance was therefore not relevant and no resource was created.
- **Recommended free isolated environment: GitHub Actions** standard runner in the private fixtures repo.
  GitHub Free permits commercial use; private repos include 2,000 minutes/month and stop rather than bill
  when no budget above $0 is set (owner to confirm in GitHub billing settings). The draft workflow uses no
  secrets, checks out the public application repo at a pinned SHA, builds 17.6 from checksum-verified
  source, then blocks all external network access for the unprivileged test user before restoring the
  fixture or running tests. Enabling it needs owner approval.
- **Note:** `effinett/muscle-Motivation` is a **public** repository, so #186's evidence and docs are public.
  They contain no credentials or customer data; fixture rows must never be added to it.

Still open: fixtures repository creation → export + manifest → 17.6 session → `build-d8.sh` → Phase 5 run → nutrition
rerun on 17.6 (including the hardening probe with `MAINTAIN`).

## 8. Findings and follow-ups
- **Serving-edit bug (pre-existing, also on `main`) — fixed in draft #187:** a plain servings edit left
  `grams`/`fiber`/`sugar` at the old totals. The fix rescales known values only (nulls stay null; a failed
  read leaves them untouched). Unit tests 9/9 (4 fail on `c42a5f0`); this DB harness detects the branch:
  `c42a5f0` → 80/4/18 (old behaviour pinned), `b1ec3b5` → 40/2/9, both 16/16
  (`evidence/2026-12-07/pre-fix-c42a5f0`, `fix-b1ec3b5`).
- **Client-role TRUNCATE/TRIGGER grants:** assessed read-only — 25/28 tables, inherited from default
  ACLs, no current exploitable path. Narrow revoke drafted (not applied) and proven safe for the nutrition
  paths on the disposable DB (`evidence/2026-12-07/hardening-b1ec3b5`). Workstream:
  `docs/security/table-privilege-hardening.md`.
- The Supabase connector reads as `postgres` (BYPASSRLS). A dedicated read-only role would be the
  safer operator identity for the export.

## 9. Phase 5 catalog restore step (owner-approved 2026-12-07)
`benchmarks/test-phase5-access.sh` restored the catalog before any of its live dependencies existed and
ignored the restore's exit status. Reproduced on PostgreSQL 16: without a pre-restore step the
production-shaped definition stops with `function public.set_updated_at() does not exist` (psql exit 3),
which the old runner would have swallowed, silently losing the trigger, RLS flag and policy. Now:
- `benchmarks/phase5-catalog/prerestore.sql` creates only `auth.role()` and `public.set_updated_at()`, both
  with MM1's exact text; the restore runs under `pipefail` and any failure exits 1.
- `postrestore.sql` re-applies MM1's client grants and fails unless count, ID and full-row fingerprints,
  columns (`8875a494…`), constraints (`e665cc89…`), indexes (`ea4451e9…`), RLS flags, policy, trigger and
  grants equal the reference, and the behaviour holds (authenticated 177, anon 0, insert denied `42501`,
  update stamps `updated_at`).
- `build-d8.sh` builds `d8` from the private fixture, refusing on any artifact-hash mismatch (tested by
  tampering) or an existing `d8`.
- Mechanics verified on disposable PostgreSQL 16 with a reconstructed definition and synthetic rows:
  structure and behaviour checks all pass and the content check fails fatally as designed. Note:
  `phase5-test-schema.sql` later redefines `set_updated_at()` without `search_path`; behaviour is identical.

## Reproduce
```sh
APP=/path/to/checkout-at-c42a5f0 PGBIN=/usr/lib/postgresql/17/bin \
  bash benchmarks/nutrition-db/run-isolated.sh        # add --pg16 on PostgreSQL 16
```
Run as a non-root user with no production credentials. Compare `evidence/meta-fp-isolated.json` with
the read-only MM1 output of `benchmarks/nutrition-db/metadata-fingerprint.sql`.
