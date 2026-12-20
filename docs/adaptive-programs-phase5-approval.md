# Adaptive Programs — Phase 5 approval packages (p5_1, p5_2; p5_3 for security review)

> **Correction (2026-12-17):** p5_4 **was applied** by the owner on 2026-12-10 as `20261210212809`.
> The payload was #182 `c934efc`, SHA-256 `1b5bfc13…5b35`, and independent verification passed
> ([handoff (aa)](https://github.com/effinett/muscle-Motivation/pull/179#issuecomment-7601077604)). The sentence below
> saying "p5_4 is NOT applied" predates that. Main's pending p5_4 (`1c2ebbb2…`) is still the stale payload:
> never replay it. Reconciliation: `docs/adaptive-programs-p182-reconciliation.md`.
>
> **Status (2026-12-10): p5_1 (`20261210192956`), p5_2 (`20261210193146`) and p5_3 (`20261210193455`) are APPLIED to
> production, each individually approved and verified. p5_4 is NOT applied.** The 2026-12-06 hold on p5_4 is
> **reconciled**: the revised 30/45-minute workouts were approved by the owner on 2026-12-07 at #182 `7350b1b`, and the
> generated payload (SHA-256 `1b5bfc1325df176afe33e5b236da9adb464be95de9d81c2a04225050ff1e5b35`, recovery
> `5e16c38b7a4e1f8b85a022167a179ee3f65247c21294c80f3871a3dc4c6d8dc4`) passed PostgreSQL 17.6 validation (fixtures run
> 48472983963). **That approved file lives only on #182 (draft, unmerged); the p5_4 file currently on `main`
> (`1c2ebbb2…`) is the older, un-revised payload and must NOT be applied.** p5_4 still needs its own approval, naming the
> exact hash. Design and isolated test: `docs/adaptive-programs-phase5-storage.md` (94/94).

Each migration is applied only after its own explicit approval, in order p5_1 → p5_2 → p5_3, each
through `apply_migration` (tracked), never `execute_sql`. Immediately before each one, its own
**stage preconditions** (§0a) are re-checked read-only and must hold. §0 is the starting snapshot only.
**Recoveries are never run automatically.**

## 0. Production preflight (read-only, 2026-12-06 17:15 UTC)

| Check | Expected | Production |
|---|---|---|
| Latest applied migration | `20261210183917` (catalog release 3, applied 2026-12-10; was `20261205231336`, release 2, at the 2026-12-06 read) | re-read immediately before each step; as of 2026-12-10 `20261210183917` ✓ |
| `public.exercises` | 187 rows, 64 Bodyweight, sorted-id md5 `77ff364e3477aeb2761242c3a23a7c15` (release 3; was 177 rows) | 187 ✓ (verified 2026-12-10). The p5 files read no exercise row except p5_4's reference check, whose 51 exercises are all original rows |
| PostgreSQL | — | 17.6 (the isolated test ran on 16; see §4) |
| `program_routine_variants`, schema `mm_private`, helper `mm_private.platform_routine_published(uuid)`, index name `program_routine_variants_routine_id_idx` | absent | absent ✓ |
| Dependencies: `program_routines`, `workout_templates`, `programs`, `purchases`, `profiles`, `public.set_updated_at()`, `gen_random_uuid()` | present | present ✓ |
| `profiles.equipment` | absent | absent ✓ (19 profiles) |
| `workout_templates` policies (name : command : permissive : roles) | delete d, insert a, select r, update w; all permissive, `{authenticated}` | exactly that ✓ |
| `program_routines` policies | `program_routines_read_entitled` r, permissive, `{authenticated}` | exactly that ✓ |
| `workout_templates_select` expression (md5) | `8e0f8696a1da865d4f21b75766c8ee10` (= the reviewed `SELECT_POLICY_BEFORE`) | `8e0f8696…ee10` ✓ |
| Row-level security on `workout_templates`, `program_routines`, `profiles` | on, not forced | on, not forced ✓ |

> **2026-12-10 update (documentation only):** catalog release 3 changed the latest migration and the catalog size. No p5 SQL file was edited, no check was weakened, and the validated hashes stand; none of the p5 files compares against the latest migration version or the exercise count (they check their own objects). The 2026-12-06 evidence below (94/94 on the 177-row catalog) carries forward because the ten additions are unreferenced by p5_4. Rerun this table read-only immediately before any step.

## 0a. Stage preconditions (re-checked immediately before each step)

The common rows hold at every stage: dependencies present; `workout_templates` and `program_routines`
policy sets exactly as in §0; RLS on and not forced.

| Before | Latest migration is | `program_routine_variants`, `mm_private`, helper | `profiles.equipment` | `workout_templates_select` md5 |
|---|---|---|---|---|
| **p5_1** | `20261210183917` (was `20261205231336` before release 3) | absent (index name free) | absent | `8e0f8696…ee10` (original) |
| **p5_2** | p5_1's version (recorded at apply) | present, exactly as p5_1 verifies it (one policy, `authenticated:SELECT`, definer helper not executable by `anon`), **0 rows** | absent | original |
| **p5_3** | p5_2's version | as before p5_2, still 0 rows | present: `text[]`, nullable, no default | original (p5_3 itself refuses anything else, and accepts the complete post-text only as a replay) |
| **p5_4** (approved programming, own approval pending) | `20261210193455` (p5_3's version) | as before p5_3 | present | the reviewed post-p5_3 text |

A step whose own preconditions do not hold is not applied: the deviation is reported for review. Each file
also enforces its preconditions itself and aborts with nothing changed.

## 1. p5_1 — `program_routine_variants` (new table) — for approval

| | |
|---|---|
| File | `supabase/pending/phase_439h_p5_1_program_routine_variants.sql` |
| sha256 | `7d4feb78575a8ec1c32e9328e5c5459743c5b450f23a78532b0b6fadd444434a` |
| Recovery | `phase_439h_p5_1_program_routine_variants_recovery.sql` · sha256 `ef2b86286381bab67dac8f5f2cfbd679c5d8ef3c2691072b0d00ebf871c4169d` |
| Runs as | one `DO` statement: commits or rolls back whole |

**Expected changes (all new; nothing existing is altered):**
1. Schema `mm_private`: `USAGE` for `authenticated` only (revoked from `PUBLIC` and `anon`). Not in the API's exposed schemas.
2. Function `mm_private.platform_routine_published(uuid)`: `SECURITY DEFINER`, `STABLE`, `search_path = public, pg_temp`. Returns whether a Routine is a published platform Routine. `EXECUTE` for `authenticated` only.
3. Table `public.program_routine_variants` (8 columns), with:
   - one unique constraint (`program_routine_id, setup`), one index on `routine_id`, setup limited to `'home'`;
   - foreign keys to `program_routines` (cascade) and `workout_templates` (restrict);
   - row-level security on, with one read policy: an entitled member **and** a published Routine;
   - grants: `SELECT` for `authenticated` only, nothing for `anon`;
   - an `updated_at` trigger using the existing `set_updated_at()`.
4. **0 rows.** Nothing reads the table until phase 6, behind a flag.

**Verification after apply** (the file checks this itself and aborts otherwise; repeated read-only afterwards):
- the column signature;
- exactly one policy, with the reviewed text, command, mode and roles;
- grants = `authenticated:SELECT`;
- the helper is a definer function, not executable by `anon`;
- 0 rows;
- a migration-history row for the version.

**Replay:** running it again verifies and changes nothing.

**Recovery conditions (owner approval only):** it drops the table, the helper and (if empty) the schema, and only while:
- the table has **0 rows** (p5_4's recovery must run first);
- no `workout_templates` policy reads the table (p5_3's recovery must run first).

Otherwise it refuses with the reason. A replay of the recovery is a no-op.

**Risk:** low. New objects only, invisible to the app. Customer-visible effect: none.

## 2. p5_2 — `profiles.equipment` (new column) — for approval

| | |
|---|---|
| File | `supabase/pending/phase_439h_p5_2_profiles_equipment.sql` |
| sha256 | `99a31f29058c4287b0fe954ca5de9760536b50627700841a509a3a9879489d10` |
| Recovery | `phase_439h_p5_2_profiles_equipment_recovery.sql` · sha256 `e7c6b0e3be38a6aa098a0011ce34d843285d2a3ea8b3d617124522d3c2ede197` |
| Runs as | one `DO` statement |

**Expected changes:** one column, `profiles.equipment text[]`.
- It is nullable, with **no default**, so all 19 existing profiles stay `NULL` and behave exactly as today.
- A column comment records the contract: `NULL` = not set (derive from `gym_access`); `'{}'` = owns no equipment.
- No row is updated. The profiles policies are unchanged: own-row insert, update and read, as today. Nothing reads the column until phase 6, behind a flag.

**Verification after apply:** the type is `text[]`, nullable, with no default; the comment is present; the count of non-NULL values is 0.

**Recovery conditions:** it drops the column only while **every** value is `NULL`. An empty-array answer ("no equipment") counts as saved data and blocks the drop.

**Risk:** low. Adding a nullable column with no default is a catalog-only change in PostgreSQL and does not rewrite the table. Customer-visible effect: none.

## 3. p5_3 — Routine read policy — for separate security review

| | |
|---|---|
| File | `supabase/pending/phase_439h_p5_3_routine_read_policy.sql` |
| sha256 | `a7489f1fa725e48f9c4e9c927a5a25654c70e8c212e27209a159396b5c761734` |
| Recovery | `phase_439h_p5_3_routine_read_policy_recovery.sql` · sha256 `b0e1fdbb22956fe8d15a2683e1e67eb4bbf7ec5028261787f448260e47a115aa` |

**What changes:** `workout_templates_select` keeps today's expression verbatim and gains **one** OR-branch. A
member may read a platform Routine that is `published` and linked from `program_routine_variants` to a
Program they are entitled to: the same purchase / membership test as today's path, character for
character (`phase5-storage.test.js` asserts the two entitlement clauses are identical).

**Security review checklist**

| Question | Answer and evidence |
|---|---|
| Can anyone read something today's policy hides? | Only a **published** platform Routine linked through a variant to a Program the member is entitled to: the exact conditions of today's path. Private home Routines (p5_4) stay invisible: tested at 0 for member, buyer, other-Program buyer, free, lapsed and signed-out |
| Can `anon` reach it? | No. The policy is `TO authenticated`; `anon` has no grant on the variant table and no `EXECUTE` on the helper (tested: permission denied) |
| Can a member write through it? | No. It is a `SELECT` policy. Insert, update and delete policies are untouched and pinned; no write grant on the variant table (tested) |
| Policy recursion? | None. The Routine policy reads variants; the variant policy calls a `SECURITY DEFINER` helper that reads Routines with the owner's rights, so the two policies never invoke each other |
| Drift? | Before changing anything the file requires the exact current expression (md5 `8e0f…ee10`), the exact 4-policy set (names, commands, permissive, roles), the single `program_routines` policy, RLS on, and p5_1's table, policy, grants and helper exactly as reviewed. Replay accepts only the complete reviewed post-text. Every deviation aborts with nothing changed (tested, including extra permissive and restrictive policies, re-targeted roles, RLS off, grant drift) |
| `SECURITY DEFINER` hygiene | Fixed `search_path = public, pg_temp`; fully qualified table reference; returns a boolean only (no row data); `STABLE`; not in an API-exposed schema; `PUBLIC` and `anon` revoked |
| Rollback | The recovery restores today's exact expression, only from the exact reviewed post-text, and re-verifies the policy set |

**Reviewer actions requested:** confirm the checklist, and confirm that `mm_private` stays out of the API's
exposed schemas (Supabase → API settings). p5_3 is applied only after this review and its own approval.

## 4. Residual risks recorded

- **PostgreSQL 17 vs 16.** The isolated test ran on 16.15; production is 17.6. Each guard compares
  PostgreSQL's own normalised text (`pg_get_expr`), and production's current policy text already equals
  the reviewed text captured locally byte for byte. If 17 printed the new variant policy differently,
  p5_1's own verification would **abort and roll back** (fail-safe), and the pinned text would be
  re-captured and reviewed. It cannot apply a wrong policy.
- **p5_4 is no longer held for programming** (reconciled 2026-12-10, see the status above). It remains unapplied and needs its own approval for the exact validated payload, after the stage preconditions are re-read.