# Database structure (Supabase / Postgres)

Non-secret record of the Muscle Motivation database **structure**. It contains no
customer data, no auth users and no credentials.

| Path | What it is |
|---|---|
| `schema/current-schema.sql` | **Authoritative rebuild file.** Complete current structure of schema `public` (28 tables, constraints, indexes, row-level security, 62 policies, functions, triggers, grants, comments) plus the `auth.users` sign-up trigger and the `ensure_rls` event trigger. Schema only — no rows. Includes p5_1–p5_3, added by hand on 2026-12-17 from the applied migration text and the MM1 catalog read (see "Applied history recorded 2026-12-17"). Not a full dump. |
| `schema/baseline-pre-2026-06-09.sql` | Objects created before migration tracking began (`profiles`, `handle_new_user` + `on_auth_user_created`, `rls_auto_enable` + `ensure_rls`). Only needed to replay history. |
| `migrations/` | The 95 migrations applied to production (as of 2026-12-29, equal to production's 95 history entries), with their original version numbers. History, not a rebuild script — see below. |

## Rebuild the structure on a new Supabase project

Apply `schema/current-schema.sql` once to a new, empty project (SQL editor or `psql`).
Supabase itself provides the roles, the `auth` schema and extensions. Data is restored
separately from the encrypted private backup, never from this repository.

## Pending migrations (`pending/`)

`pending/` holds reviewed migrations that are **not applied**. Nothing reads them at runtime and they are
not part of the rebuild order. A pending file moves into `migrations/` with its applied version only after
the owner approves applying it and it has been applied with `apply_migration`.

Security remediation (audit finding X-1, PR A) adds three **owner-run, SQL-editor** files that are not
schema migrations and never move into `migrations/`: `pending/security_legacy_account_review.sql`
(read-only, counts only), `pending/security_legacy_reverify.sql` (**customer-impacting, owner approval
required**). It clears each selected legacy password and revokes refreshable sessions once.
It preserves the account and its confirmation timestamp. Users recover through their mailbox or
verified Google sign-in. The ledger holds no passwords or tokens. The companion
`_recovery.sql` reports recovery status. Re-running the repair preserves subsequent passwords
and sessions. Check it with `pending/security_check/run.sh` on disposable PostgreSQL.

- `pending/progress_measurements_and_custom_muscles.sql` (+ `_recovery.sql`) — **proposal, not applied** (PR #241). One additive
  change for the Progress body map. `measurement_logs` gets ten empty inch columns (forearm, calf, and an optional left and right for
  upper arms, forearms, thighs and calves) with the same 0–200 check as the other sites; `measurement_logs_any_site_check` becomes
  `measurement_logs_has_value_check`, which counts them. `arm_in` and `thigh_in` keep meaning "side not recorded" and nothing is copied
  into a side. `user_exercises` gets `muscle_kind`, `primary_muscle` and `secondary_muscles` (check `user_exercises_muscles_check`);
  existing custom exercises stay unclassified. A delete guard (trigger `measurement_logs_keep_unseen`, function
  `delete_measurement_log`, both with the caller's own rights) keeps new values when an older app version deletes a day it cannot
  fully show. The function deletes a day only if it still holds what the person was shown. No row, policy or existing grant changes. FRESH, REPLAY and abort on a partial state. Recovery
  refuses once any new column holds a value, and outside READ COMMITTED. **Deploy order:** the app reads either schema, and the app that is live today keeps
  working after it, so apply it first and deploy second. Proven on disposable PostgreSQL 16 and 17 by
  `benchmarks/test-progress-migration.sh` (178 checks) and, against the whole schema, `benchmarks/verify-progress-migration-full.sh`
  (23 checks). Release and rollback: `docs/progress-2-release-plan.md`. Owner approval for this file on its own.
- `pending/catalog_secondary_muscles.sql` (+ `_recovery.sql`) — **proposal, not applied** (PR #241). Adds a helper muscle to five
  exercises (sets A1 and A3 of `docs/exercise-muscle-audit.md`) and changes nothing else. **Needs catalog release 4 first**: it checks
  release 4's end state and the same 187-row fingerprint, and refuses otherwise. Afterwards release 4's own recovery refuses.
  Proven on disposable PostgreSQL 16 and 17 by `benchmarks/test-catalog-secondary-muscles.sh` (22 checks). Owner approval for this file on its own.
- `pending/workout_session_inactivity.sql` (+ `_recovery.sql`) — **draft, not applied** (workout auto-close, roadmap
  §10.20). Adds nullable `workouts.last_activity_at`, `active_seconds` and `parked_at` (existing rows stay NULL) and
  `session_rev` (0), activity triggers on `workout_sets` and `workout_exercises`, finish and delete guards on `workouts`, and `public.workout_session`
  (SECURITY INVOKER, `authenticated` only). Apply it **before** p6_3, which now reads `parked_at`. The app works before and
  after it. Recovery refuses while a workout is parked or p6_3 is present. Tested on disposable PostgreSQL 16 by
  `benchmarks/test-workout-session.sh`; production runs 17, so rerun on 17 before approval. Owner approval only.
- `pending/measurement_logs_shoulders_recovery.sql` — the recovery for `20261229000851` (below). Removes the
  shoulders column only while nobody has saved a shoulder measurement; refuses otherwise. Deploy an app version that
  does not read the column first. Owner approval only; never run automatically.
- `pending/phase_439h_home_catalog_additions_4.sql` (+ `_recovery.sql`) — catalog release 4, **draft, not
  applied**: six Front Raise / Upright Row rows, inserts only. Generated by
  `benchmarks/build-home-catalog-migration-4.js`. **Guarded:** it carries the full-row fingerprint
  `ae39e8d34880b94dda2c34c6d9843113` from the owner-approved read-only production read of 2026-12-17, so FRESH
  aborts before any write if any of the 187 rows changed since. REPLAY and the recovery check the same
  fingerprint over the 187 original rows (round 4), so an edited original is never certified or deleted
  around. Proven on disposable PostgreSQL by `benchmarks/dry-run-catalog-release-4.sh` (S0–S13). SHA-256: SQL
  `af2406a2…d60d`, recovery `c062106a…96e6`.
  `docs/adaptive-programs-catalog-release-4.md`.
- `pending/phase_439h_home_catalog_additions_2_recovery.sql` — the recovery for `20261205231336`
  (below): deletes exactly those seven rows and gives the alias back to Dumbbell Row, only from the exact
  post-release state and only while nothing references them; aborts otherwise. Owner approval only; never
  run automatically; once the additions are in use, roll forward instead.
- `pending/phase_439h_p6_1_workouts_prescription.sql` (+ `_recovery.sql`) — **proposal, not applied** (PR #203;
  hardened 2026-12-17). Requires p5_1 (`mm_private`). Adds the nullable `workouts.prescription jsonb` (the beginner-ramp
  original-prescription snapshot), the CHECK `workouts_prescription_shape` (`mm_private.workout_prescription_valid`,
  the same rules `ramp-exposure.js` reads) and the BEFORE UPDATE trigger `workouts_prescription_immutable`, which
  rejects any change after INSERT — value to value, value to NULL, and NULL to value (no backfill of history), for
  every role including the service role. No policy or grant on `workouts` changes: `workouts_own` decides access. No
  existing row changes. FRESH, REPLAY and abort on any partial or tampered state. REPLAY verifies the column, the
  check text, the trigger (no arguments, WHEN or column list), both function digests **and the full security state**
  (round 4): language, SECURITY INVOKER, volatility, parallel safety, `search_path`, return type, owner, the exact
  EXECUTE grantees (the trigger function: owner only, service role revoked too) and RLS with `workouts_own`.
  Recovery locks `workouts` first, then removes all of it only while no workout has a snapshot.
  Proven on disposable PostgreSQL 16 with synthetic accounts by `benchmarks/test-p6_1-prescription.sh` (61 checks, incl. a raw-JSON parity corpus with one documented stricter case;
  rerun on 17 before approval). **Deploy order:** the migration may be applied any time (a flags-off client never
  sends the column); a client with the flag on sends the snapshot in the Start INSERT and, if the column is absent,
  starts without it. **Rollback limit:** once one snapshot exists, roll forward; never edit or clear snapshots.
  Owner approval for this file on its own.
- `pending/phase_439h_p6_2_profiles_movement_abilities.sql` (+ `_recovery.sql`) — **proposal, not applied** (PR #203,
  2026-12-17). Requires p5_1 (`mm_private`). Adds the nullable `profiles.movement_abilities jsonb` (abilities the
  person states: `{v:1, items:[{code, can}]}`) and the CHECK `profiles_movement_abilities_shape`
  (`mm_private.movement_abilities_valid`: exact keys, version 1, at most 50 items, codes = `session-loader.js`
  `ABILITY_CODES`, each code once, so a conflicting record cannot be stored). No policy or grant changes; the
  own-row profile policies decide access. Every existing profile stays NULL (today's behaviour). FRESH, verified
  REPLAY (column, check text, function digest and the full security state: language, SECURITY INVOKER,
  volatility, parallel safety, `search_path`, owner, exact EXECUTE grantees, RLS), abort on partial or tampered
  state. Recovery locks `profiles`, then refuses while any profile holds a stated ability. Proven on disposable
  PostgreSQL 16 by `benchmarks/test-p6_2-abilities.sh` (45 checks; rerun on 17 before approval). No collection
  surface exists: one needs its own approval. Owner approval for this file on its own.
- `pending/phase_439h_p6_3_atomic_workout_start.sql` (+ `_recovery.sql`) — **proposal, not applied** (PR #203,
  owner round 4, 2026-12-17; owner corrections 2026-12-17; revised 2026-12-29 so a parked workout never blocks a Start).
  Requires p6_1 and `workout_session_inactivity`. Makes the whole Start one transaction:
  `public.start_workout(p jsonb)` (plpgsql, **SECURITY INVOKER**, `search_path ''`, EXECUTE for `authenticated` only)
  validates the whole request before writing anything: exact keys; required, bounded workout strings; an ISO date
  within two days of today; lower-case uuids; 1–40 exercises of 1–20 sets numbered 1..n; integer reps 1–100 (both or
  neither, low ≤ high) and target sets 1–20; weights empty or 0–2000; and a required, valid prescription whose items
  match the exercises position by position (catalog id, name, set count). The owner and completion are never
  accepted from the client. It takes a per-user transaction lock, then creates the workout, every exercise and every
  set, or nothing. A retry with the same key and the same request returns `existing` (with `completed`); the same key
  with a different request returns `key_conflict` and writes nothing; another unfinished workout returns
  `active_exists` (resume it). Adds the nullable `workouts.start_key uuid` (PLAIN `UNIQUE (user_id, start_key)`, NULLs
  distinct) and `workouts.start_digest text` (md5 of the request without the key; CHECK `workouts_start_digest_pair`:
  both or neither, 32 hex), and the BEFORE INSERT OR UPDATE trigger `workouts_start_key_guard`: it takes the same
  per-user lock on every INSERT, so an old client's direct insert waits for an in-flight atomic Start; it refuses a
  direct unfinished insert while an atomic unfinished workout exists (`55000`); the key and digest are set only
  inside `start_workout` and never changed. **Limit of this evidence:** the guard flag is a transaction-local setting
  that any role able to run SQL directly can set, so a key proves the workout came through the API path, not that it
  was created atomically by every possible writer. The key is client-generated identity, never authorization or
  entitlement: RLS decides every row. No policy or grant on a table changes; no existing row changes. FRESH, REPLAY
  (columns, both constraints, trigger shape, both digests and the full security state) and abort on partial or
  tampered state. Recovery locks `workouts`, then removes it only while no workout has a key. Proven on disposable
  PostgreSQL 16 by `benchmarks/test-p6_3-start.sh` (129 checks: every interruption boundary, every bound and
  consistency rule, the set-count invariant (target_sets = snapshot = original target; set rows = the resolved plan, 1–20), key reuse with a changed request, lost responses, duplicate retries, two devices at once, an old
  client racing an atomic Start, cross-user, signed out, historical rows, tampering, recovery; synthetic data only).
  **Deploy order:** apply p6_1, then p6_3, then (separately) the flags. With the flag on, the prescribed Start uses
  only this RPC and **fails closed** while it is absent; flags off, the RPC is never called and the direct inserts run
  unchanged. Owner approval for this file on its own.
- `pending/training_2_length_plans_live.sql` (+ `_recovery.sql`) — **proposal, not applied**: stores `length_plan`
  for every scheduled workout of Home Strength, Bodyweight Foundations, Advanced Muscle and Advanced Fat Loss, and
  removes one "Not logged" walk note from Advanced Fat Loss. `training_2_length_plans_drafts.sql` (+ `_recovery.sql`)
  does the same for the two draft Programs. Data only. Each aborts unless every workout matches the reviewed
  exercises, sets, ranges and rest and has no plan yet. Generated by
  `benchmarks/build-program-length-plans-migration.js`, proven on disposable PostgreSQL by
  `benchmarks/test-length-plans.sh`. Apply only after the app version with `plan.perSide` is live.
  `docs/pre-workout-sheet/README.md`.
- `pending/training_2_gym_length_versions.sql` (+ `_recovery.sql`) — **proposal, not applied**: adds `versions` to the 42 stored
  length plans of Muscle Gain, the 90-Day Fat Loss Blueprint and Glute Builder, so each length truly fits with main lifts kept.
  Everything else in each plan is unchanged, and the app live today ignores the new key. Aborts unless every plan is as expected.
  Generated by `benchmarks/gym-length-versions.js`, proven by `benchmarks/test-length-plans.sh`. Every workout before and after:
  `docs/pre-workout-sheet/gym-lengths.md`.
- `pending/training_2_home_both_sides_plans.sql` (+ `_recovery.sql`) — **proposal, not applied**: revision 5 of one home
  length plan (Full Body B) in `program_routine_variants`, corrected for a Dead Bug counted on both sides. Data only, 1 row.
  Aborts unless the plan is the one p5_4 stored and its Routine is still private. Generated by
  `benchmarks/home-both-sides-plans.js`, proven by `benchmarks/test-length-plans.sh`. Needed only before Home/Gym is switched on.
- `pending/phase_439h_home_catalog_additions_recovery.sql` — the recovery for `20261204142333` (below):
  deletes exactly those ten rows while nothing references them (all eight columns that store an exercise
  id are checked) and aborts otherwise. Owner approval only; never run automatically; once the additions
  are in use, roll forward instead.

## Why the migrations are not a rebuild script

Replaying `baseline` + `migrations/` in order rebuilds the same structure (verified),
but twenty-five migrations are guarded **data** migrations that assert production row state
and deliberately abort on an empty database; they contain no structural changes:
`20260825142638`, `20260904042551`, `20260920231151`, `20260929030347`, `20260930032337`,
`20261002024350`, `20261002173108`, `20261003000515`, `20261005041336`, `20261116183238`,
`20261117192044`, `20261117204221`, `20261118005437`,
`20261118044157`, `20261118052821`, `20261119070922`, `20261126182616`, `20261129053249`, `20261129061351`,
`20261130153827`, `20261204142333`, `20261205231336`, `20261125200034`, `20261210183917`,
`20261210212809`.

`20261002173108` (`phase_439b_cp4c_bodyweight_guidance_pike_lean`) updates the exercise
JSON arrays of two Bodyweight Foundations Routines (Full Body A and B) under exact-state
guards: it requires the approved live Program, Routines, links and exercise catalog, and
aborts on anything else.

`20261003000515` (`phase_439b_cp4d_bodyweight_frequency_routines`) inserts six private
platform Routine drafts and their six Bodyweight Foundations Program links (positions
4–9). It requires the approved published Program, Full Body A/B/C and their links, and
the exercise catalog, including fingerprints of the 38 equipment-free exercises it may
use and the 14 it must not. It aborts on any divergence. It publishes nothing and changes
no schedule mapping, so the drafts stay inactive. It derives the owner from Full Body
A/B/C, so it needs no session setting.

`20261005041336` (`phase_439b_cp4e_publish_bodyweight_frequency_routines`) publishes exactly
those six Routines, changing `visibility` from `private` to `published` and nothing else. It
requires each of them to match its CP4d record, plus the published Program, Full Body A/B/C, all
nine links, the equipment-free pool fingerprint and the catalog, and aborts on any divergence. It
inserts, deletes and relinks nothing and changes no schedule mapping. It checks ownership against
Full Body A/B/C rather than naming an account, so it needs no session setting either.

`20261116183238` (`phase_439b_bodyweight_rep_ranges`) changes only `reps_low` / `reps_high` at nine
slots on five Bodyweight Foundations Routines (owner-approved 2026-11-16), so no slot is a fixed
target. It proves each new array equals its old array with only those values changed, requires the
published Program, the five Routines and their links, and aborts on any divergence. It changes no
Program, link, schedule, catalog row or other Routine.

`20261117192044` (`phase_439l_home_strength_draft`, owner-approved 2026-11-17) adds Home Strength
as a **hidden draft**: one Program (`status = 'draft'`, membership-included, not standalone-purchasable,
`page_path = 'program.html?slug=home_strength'`), four private platform Routines (Full Body A/B/C and
Conditioning & Core, 25 prescription entries over 21 Dumbbell / Band / Bodyweight exercises) and their
four links (`full_a`, `full_b`, `full_c`, `conditioning_core`). It requires the exact starting catalog
counts, the exercise catalog and the Bodyweight Foundations Full Body A/B/C owner, and aborts on any
divergence. It inserts only; it publishes nothing, modifies no existing row, and creates no price,
purchase, entitlement or enrolment. It derives the owner from Full Body A/B/C, so it needs no session
setting. Publishing is a separate migration.

`20261117204221` (`phase_439l_publish_home_strength`, owner-approved 2026-11-17) publishes Home
Strength: its four Routines `private` -> `published`, then the Program `draft` -> `published`, and
nothing else. It requires every target row to match its `20261117192044` record (Routine contents by
md5), names each target by id so the unrelated private validation Routine cannot be reached, and
proves by fingerprint that no other row in `programs`, `workout_templates`, `program_routines` or
`exercises` changed. Access is unchanged: included with membership, not standalone-purchasable. It
creates no price, purchase, entitlement or enrolment.

`20261118005437` (`phase_439l_advanced_drafts`, owner-approved 2026-11-17) adds Advanced Muscle,
Advanced Fat Loss and Advanced Home Strength as **hidden drafts** in one migration: three Programs
(`status = 'draft'`, membership-included, not standalone-purchasable; 12, 12 and 10 weeks), twelve
private platform Routines (69 prescription entries over 53 exercises, copied from the approved Program
Catalog Plan) and their twelve links (`upper_a`/`lower_a`/`upper_b`/`lower_b` for Advanced Muscle and
Advanced Home Strength; `lower`, `upper`, `full_body`, `conditioning_core` for Advanced Fat Loss). It
requires the exact starting catalog counts, the exercise catalog, each Program's equipment promise and
the Bodyweight Foundations Full Body A/B/C owner, and aborts on any divergence. It inserts only; it
publishes nothing, modifies no existing row, and creates no price, purchase, entitlement or enrolment.
Publishing is a separate migration.

`20261118044157` (`phase_439l_publish_advanced_muscle`, owner-approved 2026-11-17) publishes
Advanced Muscle only: its four Routines `private` -> `published`, then the Program `draft` ->
`published`, and nothing else. It requires every target row to match its `20261118005437` record
(Routine contents by md5), names each target by id so the other Advanced drafts and the unrelated
private validation Routine cannot be reached, and proves by fingerprint that no other row in
`programs`, `workout_templates`, `program_routines`, `exercises`, `purchases`, `user_programs` or
`profiles` changed. Advanced Fat Loss and Advanced Home Strength stay drafts. Access is unchanged:
included with membership, not standalone-purchasable. It creates no price, purchase, entitlement or
enrolment.

`20261118052821` (`phase_439l_publish_advanced_fat_loss`, owner-approved 2026-11-18) publishes
Advanced Fat Loss only, with the same guards as `20261118044157`: its four Routines `private` ->
`published`, then the Program `draft` -> `published`, and nothing else. Every target row must match
its `20261118005437` record, and fingerprints prove no other row in `programs`, `workout_templates`,
`program_routines`, `exercises`, `purchases`, `user_programs` or `profiles` changed. Advanced Muscle
stays published and Advanced Home Strength stays a draft. Access is unchanged: included with
membership, not standalone-purchasable. It creates no price, purchase, entitlement or enrolment.

`20261119070922` (`phase_439l_bodyweight_fat_loss_draft`, owner-approved 2026-11-19, reviewed in
PR #128 at `a74ae30e`) adds Bodyweight Fat Loss as a **hidden draft**: one Program (`status = 'draft'`,
membership-included, not standalone-purchasable; 8 weeks, 4 days, `Bodyweight`), four private
platform Routines (21 prescription entries over 20 exercises, copied from the approved Program
Catalog Plan) and their four links (`full_a`, `conditioning_a`, `full_b`, `conditioning_b`). Every
exercise must be classified Bodyweight and be in the reviewed equipment-free pool. It requires the
exact starting catalog counts, the exercise catalog and the Bodyweight Foundations Full Body A/B/C
owner, and aborts on any divergence. It inserts only; it publishes nothing, modifies no existing row,
and creates no price, purchase, entitlement or enrolment. Publishing is a separate migration.

Two of them (`20260920231151`, `20260929030347`) reference the platform owner account.
In this repository that one value is read from a session setting instead of being written
in the file; supply it from private recovery material before replaying:

```sql
SET mm.platform_owner_id = '<platform owner account uuid>';
```

If it is not set, those migrations fail immediately. Everything else in them is exactly
the text applied in production.

## Verification (2026-10-01)

Both rebuild paths were applied to isolated throwaway Postgres 17 databases and compared
with production by a catalog fingerprint covering tables, columns, constraints, indexes,
functions, triggers, policies, RLS flags, table/column/function grants and event triggers:
identical in every category.

**Since that verification (not re-fingerprinted):** `food_search_events`
(`20261111111733`) and `usda_search_cache` (`20261111112151`), both 2026-11-11, were added
to `schema/current-schema.sql` by hand, with policy expressions, index definitions,
grants and comments copied from the live catalog. `usda_search_cache` is server-only: RLS
with no policies, and no privileges for `anon` or `authenticated`.
`20261116063127` (`food_search_events_quicklog`, 2026-11-16) replaces only the
`food_search_events` insert policy so it also accepts AI Quick Log outcomes; its live
policy text was copied into `schema/current-schema.sql` the same way.
`20261116191336` (`create_user_exercise_progressions`, 2026-11-16) adds the append-only
`user_exercise_progressions` table for Bodyweight Exercise Progression v1: owner-scoped INSERT and
SELECT policies only, no UPDATE or DELETE, nothing for `anon`. It was appended to
`schema/current-schema.sql` from the applied migration text.
`20261126182055` (`phase_439g_workout_length_columns`, owner-approved 2026-11-26) adds the nullable
`profiles.workout_minutes` (30, 45, 60 or 90; null means the 60-minute default) and the nullable
`program_routines.length_plan` jsonb (per-session essentials, minimum sets and trim/add order for
`workout-duration.js`). Structure only; existing RLS already covers both tables. Added to
`schema/current-schema.sql` by hand from the applied text.
`20261201041040` (`workout_exercises_prescribed_rep_range`, owner-approved 2026-11-30, applied
2026-12-01, PR #148) adds three nullable integer columns to `workout_exercises`: `reps_low`,
`reps_high` (the range the workout displayed) and `target_sets` (the set count it prescribed
after any length override), with no default and no backfill, plus the CHECK constraints
`workout_exercises_rep_range_chk` and `workout_exercises_target_sets_chk` and three column
comments. Structure only; the existing `workout_exercises_own` policy covers the new columns.
Column, constraint and comment text was copied into `schema/current-schema.sql` from the live
catalog. A rebuild of this snapshot then matched production on 2026-12-01 by catalog
fingerprint across all of schema `public`: 324 columns, 109 constraints, 13 column comments,
62 policies and 73 indexes (grants and functions were not part of that comparison). The repo file is production's stored statement byte for
byte (without its trailing newline); its own header still reads as it did when reviewed.
`20261126182616` (`phase_439g_muscle_gain_length_plans`, owner-approved 2026-11-26) writes
`program_routines.length_plan` for 13 Muscle Gain sessions from the pilot fixture, guarded on each
Routine's exact exercise ids and a NULL starting plan. Push B, Pull B and Legs B keep a NULL plan until
their distinct content is applied. Data only.
`20261129053249` (`phase_439g_muscle_gain_distinct_b_sessions`, owner-approved 2026-11-29) replaces the
exercises of Muscle Gain Push B, Pull B and Legs B — until then exact copies of their A sessions — with
distinct B content and stores their length plans. Guarded on each B Routine being a single-link copy of
its A with no plan. Data only; logged workouts keep their own snapshot.
`20261129061351` (`phase_439g_fat_loss_blueprint_length`, owner-approved 2026-11-29) gives the 90-Day Fat
Loss Blueprint workout length: Full Body B's Tricep Pushdown becomes Dumbbell Shoulder Press 3 × 8–12,
Push B / Pull B / Legs B get their own content (they were copies of A), and all 16 sessions get length
plans. Guarded on each Routine's exact exercise ids, a single link and a NULL plan. No Blueprint user,
enrolment or logged workout existed. Data only.
`20261130153827` (`phase_439g_glute_builder_length`, owner-approved 2026-11-30) gives Glute Builder
workout length: Glute B / Glute & Lower B put Hip Thrust in the Cable Pull-Through slot; Upper B, Upper
Push, Upper Pull, Glute Pump and Full Body Glute get their own content (they were copies of other
workouts); the 10 scheduled session names get length plans. Legacy names (Session A/B/C, Upper) and
Glute C keep their workouts and no plan. Guarded on each Routine's exact exercise ids, a single link and
a NULL plan; rollback-validated against production first. No Glute Builder user, enrolment or logged
workout existed. Data only. Pairs with the `schedules.js` 2- and 3-day change, which merged after it.

`20261204142333` (`phase_439h_home_catalog_additions`, owner-approved 2026-12-04) inserts the ten
roadmap 4.3.9H phase 3 home exercises (Dumbbell Floor Press, Band Lat Pulldown, Dumbbell Pullover,
Slider Leg Curl, Band Leg Extension, four calf raises, Brisk Walk) into `exercises` and nothing else:
FRESH 160 → 170 rows (56 Bodyweight, sorted-id md5 `37a03cead5e0d6a2bdb7693f21745ac6`), with a
fingerprint proving the existing rows unchanged; REPLAY is a verified no-op; anything else aborts.
Generated by `benchmarks/build-home-catalog-migration.js` from `benchmarks/home-catalog-additions.js`.
The file is the exact text applied (sha256 `47623d2b…`, matched against
`supabase_migrations.schema_migrations` after applying), which is why its first line still reads
"PENDING — not applied". Release record: `docs/adaptive-programs-phase3-dry-run.md` §10. Recovery:
`pending/phase_439h_home_catalog_additions_recovery.sql`. Data only.

`20261205231336` (`phase_439h_home_catalog_additions_2`, owner-approved 2026-12-05) inserts the seven
roadmap 4.3.9H catalog release 2 exercises (Dumbbell Bent-Over Row, Floor Dumbbell Pullover, Dumbbell Hip
Thrust, Hamstring Walkout, Band-Assisted Chin-Up, Negative Chin-Up, Close-Grip Push-Up) and moves one
alias, `bent over dumbbell row`, from Dumbbell Row to Dumbbell Bent-Over Row; nothing else. FRESH only
from the exact reviewed 170-row state (full-row fingerprint `4720d0db7d3fdce8213286612a8a5bec`) → 177 rows
(59 Bodyweight, sorted-id md5 `5b195d9cc61eb986463bacab928227c8`); REPLAY is a verified no-op; anything
else aborts. Generated by `benchmarks/build-home-catalog-migration-2.js` from
`benchmarks/home-catalog-additions-2.js`; tested on an exact local replica first. The file is the exact
text applied (sha256 `15a31cae…`, matched against `supabase_migrations.schema_migrations` after
applying), which is why its first line still reads "PENDING — not applied". Release record:
`docs/adaptive-programs-catalog-release-2.md` §10. Recovery:
`pending/phase_439h_home_catalog_additions_2_recovery.sql`. Data only.

`20261229000851` (`measurement_logs_shoulders`, owner-approved 2026-12-28, applied 2026-12-29, PR #240) adds the
nullable `measurement_logs.shoulders_in` with the same 0–200 check as the other sites, and replaces
`measurement_logs_not_empty` with `measurement_logs_any_site_check`, which counts it too. Structure only; the table
had no rows and its policies and grants are unchanged. The live column and its check were read back after applying.
The file keeps the exact text that was applied, so its header still reads "PENDING". The same structure was added to
`schema/current-schema.sql` by hand from the applied text.

### Applied history recorded 2026-12-17 (repository files only)

Six migrations were applied to production but their files had not been moved here. A read-only production
check on 2026-12-17 compared each stored statement with the file below: equal after removing leading SQL
line comments, surrounding whitespace and an optional final semicolon. Every file keeps its exact historical
bytes, comments included (some first lines still read "PENDING — not applied", as release 1 and 2 do). No
migration was re-run, edited or regenerated; the repository move changes nothing in any database.

| Version | File | sha256 | Source of the bytes | Kind |
|---|---|---|---|---|
| `20261125200034` | `20261125200034_phase_439l_advanced_day_splits.sql` | `ac1081e0…d757` | PR #143 `d9a150c` (unmerged); stored statement md5 `2c224f8fc049c7a3beaa9b3753adaa5b` equals the md5 of this file with surrounding whitespace trimmed | data: 18 private Advanced Routines + 18 links |
| `20261210183917` | `20261210183917_phase_439h_home_catalog_additions_3.sql` | `8a87219b…66c3` | main (was `pending/`) | data: catalog release 3 |
| `20261210192956` | `20261210192956_phase_439h_p5_1_program_routine_variants.sql` | `7d4feb78…434a` | main (was `pending/`) | **structure**: `program_routine_variants`, `mm_private` |
| `20261210193146` | `20261210193146_phase_439h_p5_2_profiles_equipment.sql` | `99a31f29…9d10` | main (was `pending/`) | **structure**: `profiles.equipment` |
| `20261210193455` | `20261210193455_phase_439h_p5_3_routine_read_policy.sql` | `a7489f1f…1734` | main (was `pending/`) | **policy**: `workout_templates_select` second read path |
| `20261210212809` | `20261210212809_phase_439h_p5_4_muscle_gain_home_variants.sql` | `1b5bfc13…5b35` | PR #182 `c934efc` (the approved payload) | data: 13 private home Routines + 13 variants |

- **Stale payload removed:** main's `pending/phase_439h_p5_4_muscle_gain_home_variants.sql` (`1c2ebbb2…`) was
  the older, un-revised draft and was never applied. It is deleted; never recreate or replay it.
  `benchmarks/build-muscle-gain-home-phase5.js` now writes into this folder and refuses to overwrite an applied
  file with different bytes.
- **Recoveries stay in `pending/`, unapplied:** release 3 and p5_1–p5_4.
- **Day splits (`20261125200034`):** the routines exist in production, but #143's `schedules.js` change is not
  merged, so Advanced Muscle and Advanced Home Strength still schedule only the four Upper/Lower sessions and the
  18 private Routines are unused. Whether to ship that mapping is a separate product decision.
- **In `schema/current-schema.sql` since 2026-12-17 (owner round 4 WP9):** the structure of p5_1, p5_2 and p5_3, in
  its own section at the end of the file. Sources, and nothing else:
  - DDL and policy expressions: the exact applied migration text;
  - ACLs, owners and RLS flags: the owner's read-only catalog read "MM1" (2026-12-17), covering
    `program_routine_variants`, `mm_private` and its helper, `profiles.equipment`, and the RLS, grants and
    policies of `profiles`, `workout_templates` and `program_routines`.

  It is **not** a full dump and was not re-fingerprinted against production.
  `benchmarks/test-schema-snapshot-p5.sh` rebuilds the snapshot in disposable PostgreSQL 16, with Supabase's
  default table privileges reproduced. It compares every object of the section with a rebuild that applies
  the three migration files byte for byte (columns, constraints, index, trigger, RLS flags, ACLs, policies,
  helper definition and ACL, schema ACL, column comment): all identical, plus the MM1 ACLs. A tampered copy fails.
  `current-schema.test.js` (in `npm test`) fails if any object a `pending/` migration (or #203's p6_1–p6_3)
  creates appears in the snapshot, or if the snapshot cites a migration that is not in `migrations/`.
- **Privilege findings (observed in MM1; recorded, NOT changed).** Recommendations need their own reviewed
  migration and owner approval:
  - `profiles` and `workout_templates` grant **all seven** table privileges to `anon` and `authenticated`.
    RLS (enabled, not forced) is the only barrier. No policy admits `anon` today: `workout_templates` policies are `TO authenticated`, and the
    `profiles` policies are `TO public` but require `auth.uid() = id`, which is null for `anon`. So `anon` reads
    and writes nothing today. But `TRUNCATE` is not governed by RLS: a role holding it can empty the table.
    Recommendation: revoke `TRUNCATE`, `REFERENCES` and `TRIGGER` from `anon` and `authenticated` on every
    public table, and all privileges from `anon` where no `anon` policy exists. Verify first that no
    client path depends on them.
  - `program_routines` grants `anon` and `authenticated` `SELECT, TRUNCATE, REFERENCES, TRIGGER`. Same
    `TRUNCATE` concern; `SELECT` is policy-gated.
  - The 2026-10-01 snapshot lists `MAINTAIN` (a PostgreSQL 17 privilege) in its grants, and MM1 reports
    seven privileges with no `MAINTAIN`. Either production runs a version without it, or the read omitted
    it. Not resolved here; the existing grant lines are left as they were.
  - `program_routine_variants` matches its design: `authenticated` `SELECT` only, `service_role` the seven,
    nothing for `anon` or `PUBLIC`. The `mm_private` helper is executable by `authenticated` only.
