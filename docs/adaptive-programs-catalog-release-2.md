# Adaptive Programs — catalog release 2: release package (for owner approval)

> **Status: PREPARED, NOT APPLIED (2026-12-04).** The seven additions approved for preparation in the
> owner review of 2026-12-04 (catalog proposal 2) plus the one approved alias move, prepared as a
> separate guarded release following the Phase 3 process (`docs/adaptive-programs-phase3-dry-run.md`).
> Applying it needs the owner's explicit approval. Nothing here changes a Program, Routine, user record
> or permission.

## 1. What it does

| # | Exercise | Equipment tag | Needs | Equipment-free | Joins family |
|---|---|---|---|---|---|
| 1 | Dumbbell Bent-Over Row | Dumbbell | dumbbells | no | row |
| 2 | Floor Dumbbell Pullover | Dumbbell | dumbbells | no | pullover (reduced range) |
| 3 | Dumbbell Hip Thrust | Dumbbell | dumbbells + bench | no | hip-thrust |
| 4 | Hamstring Walkout | Bodyweight | nothing | **yes** | leg-curl (emphasis: hip extension) |
| 5 | Band-Assisted Chin-Up | Band | pull-up bar + **loop band** | no | pull-up (easier level) |
| 6 | Negative Chin-Up | Bodyweight | pull-up bar; **ability on record** | no (reviewed exclusion) | pull-up (eccentric) |
| 7 | Close-Grip Push-Up | Bodyweight | nothing | **yes** | push-up (close grip) |

- Catalog **170 → 177** rows; Bodyweight-tagged **56 → 59**; equipment-free allowlist **41 → 43**.
- **One change to an existing row:** the alias `bent over dumbbell row` moves from Dumbbell Row
  (`c06a8a91-…`, the one-arm row) to Dumbbell Bent-Over Row. Nothing else on Dumbbell Row changes.
- Band-Assisted Chin-Up is classified like the machine Assisted Pull-Up (the assistance sets the
  resistance: tag Band, `is_bodyweight` false). `is_assisted` stays false for all seven: band
  assistance is not a logged counterweight, so progression is not reversed.
- Lying Dumbbell Leg Curl is **not** included (owner decision).
- Source of truth: `benchmarks/home-catalog-additions-2.js`. Generated files (tests prove they match):
  `supabase/pending/phase_439h_home_catalog_additions_2.sql` and
  `supabase/pending/phase_439h_home_catalog_additions_2_recovery.sql`.

## 2. Fingerprints (verify before applying)

| File | sha256 |
|---|---|
| `phase_439h_home_catalog_additions_2.sql` | `15a31caaced5d5fc9671526a96de76b8bb860b04b520c7919e495b218fe12c42` |
| `phase_439h_home_catalog_additions_2_recovery.sql` | `1921453292d83c1a56cc314bb415d131d5307b396833fbe94c19f41f63befe72` |

Both are pinned in `home-catalog-additions-2.test.js`.

## 3. Safety design

One `DO` block, all-or-nothing, `LOCK TABLE public.exercises IN SHARE ROW EXCLUSIVE MODE`.

- **FRESH** only from the exact reviewed state, read from production 2026-12-04 after release 1:
  170 rows, 56 Bodyweight, sorted-id md5 `37a03cead5e0d6a2bdb7693f21745ac6`, **full-row fingerprint
  `4720d0db7d3fdce8213286612a8a5bec`** (every column of every row — stricter than release 1), Dumbbell
  Row's alias list exactly as read, none of the seven ids or names present, and no existing name or
  alias colliding with a new one except the alias being moved.
- **Writes:** inserts the seven; `UPDATE … SET aliases` on Dumbbell Row only where its aliases still
  equal the reviewed list (exactly one row, or abort).
- **Post-conditions (in the same transaction):** 177 rows, 59 Bodyweight, the new id md5
  `5b195d9cc61eb986463bacab928227c8`; the seven byte-exact; the alias on exactly one row, the new one;
  Dumbbell Row's other columns unchanged (only `updated_at`, bumped by the trigger); every other row's
  full-row fingerprint unchanged.
- **REPLAY:** the exact 177-row post-state with the alias moved → verified no-op.
- **Anything else** (partial, diverged, collision) aborts before writing.

**Recovery** (never run automatically; owner approval only): deletes the seven and gives the alias back
— only from the exact post-state, only while nothing references the additions (5 FK columns + 3 JSON
columns, the same list as release 1), and verifies the 170-row id md5, every other row unchanged, and
Dumbbell Row's other columns unchanged. Once any addition is used (a logged set, a PR, a favorite, a
template or a Program), recovery refuses: roll forward instead.

## 4. Dry run (local PostgreSQL 16, 2026-12-04)

Replica: release 1's 160-row baseline + the applied release 1 migration = the production 170 rows with
identical ids, names, aliases and classification (per-column fingerprints equal production for every
column except `instructions`, `tips` and `is_assisted`, which the local seed does not carry — not
touched by this release). Plus the `updated_at` trigger and the eight reference columns. Script:
`benchmarks/dry-run-catalog-release-2.sh`.

| # | Scenario | Result |
|---|---|---|
| S1 | The exact pending file on the replica | **Aborted** before writing: full-row fingerprint differs from production's — the guard works |
| S2 | FRESH (fingerprint constant set to the replica), then again | Inserted 7, moved the alias: 177 rows, 59 Bodyweight, md5 `5b195d9c…`; every other row unchanged. Second run: **REPLAY**, no write |
| S3 | Recovery, then again | Back to 170, md5 `37a03cea…`, alias on Dumbbell Row, content equal to the replica; second run: no-op |
| S3b | Re-apply after a recovery | **Aborted**: Dumbbell Row's `updated_at` moved, so a new reviewed read is required (by design) |
| S4 | One of the seven already present | **Aborted** (PARTIAL) |
| S5 | Dumbbell Row's aliases changed since the read | **Aborted** (fingerprint) |
| S6 | An unrelated row edited since the read | **Aborted** (fingerprint) |
| S7 | An existing row already uses a proposed alias | **Aborted** (collision) |
| S8 | Recovery while an addition is logged in a workout | **Refused** ("in use; roll forward") |
| S9 | Recovery when the alias was moved by hand but nothing inserted | **Refused** (unexpected state) |

## 5. Resolver before and after the alias move

Tested in `home-catalog-additions-2.test.js` (resolver over the 170 and 177 catalogs) and in the
exercise benchmark (15 new cases, 241/241).

| Query | Before (170) | After (177) |
|---|---|---|
| bent over dumbbell row | Dumbbell Row | **Dumbbell Bent-Over Row** |
| dumbbell bent-over row | Dumbbell Row (closest name) | **Dumbbell Bent-Over Row** |
| two arm dumbbell row | no match | Dumbbell Bent-Over Row |
| db row / one arm dumbbell row / single arm dumbbell row / dumbbell row | Dumbbell Row | Dumbbell Row |
| bent over row / barbell bent over row | Barbell Row | Barbell Row |
| assisted chin up | Chin-Up (closest name) | **Band-Assisted Chin-Up** |
| assisted pull up | Assisted Pull-Up | Assisted Pull-Up |
| chin up | Chin-Up | Chin-Up |

**History, saved workouts and progression are intact:** they are keyed by exercise id, and the picker
saves the canonical id and name, never alias text. Dumbbell Row keeps its id and name; its one logged
use in production (`workout_exercises`, named "Dumbbell Row") and every template, PR and favorite that
points at it are unchanged. One legacy history row named "Dumbbell Hip Thrusts" (no exercise id) exists;
legacy rows are never re-guessed, so it stays as it is.

## 6. Swap, filters and Programs on 177

- **Swap:** 24 of the 170 lists change, and only by an addition joining or pushing out the tail of a
  tier; nothing is reordered or moves tier (tested). Changed: Hip Thrust, Leg Curl, Single-Leg Hip
  Thrust, Barbell Row, Dumbbell Row, Chin-Up, Pull-Up, Straight-Arm Pulldown, Glute Bridge, Single-Leg
  Glute Bridge, Machine Hip Thrust, Smith Machine Hip Thrust, Seated Leg Curl, Lying Leg Curl,
  Close-Grip Bench Press, Chest-Supported Dumbbell Row, T-Bar Row, Pendlay Row, Inverted Row, Band Row,
  Assisted Pull-Up, Cable Pullover, Dumbbell Pullover, Slider Leg Curl. Notable: Close-Grip Bench Press
  gets its first genuine replacement, Close-Grip Push-Up (Bench Dip stays a related choice); Leg Curl
  gains Hamstring Walkout (close, not direct). No addition is ever offered as "not a replacement".
- **Suitability** expectations run on all three catalogs (160, 170, 177); training intent reviewed:
  all seven are strength.
- **Equipment-free filtering:** the allowlist gains exactly Hamstring Walkout and Close-Grip Push-Up
  (43); Negative Chin-Up is a reviewed exclusion; Band-Assisted Chin-Up is never equipment-free.
  `exercise-filters.js` lists the two ids now; an id not yet in the catalog matches nothing, so this is
  safe before and after applying.
- **Engine:** requirement rows for all five non-free additions; a new equipment item `loop_band`
  (ordinary bands never stand in); Negative Chin-Up needs an ability on record
  (`ABILITY_REQUIREMENTS`) and is never chosen automatically today.
- **Adaptive matrix:** 5,120 weekly runs (the loop band doubles the earlier 2,560) pass every hard check
  at full volume and with the beginner ramp — see `docs/adaptive-programs-phase4-review.md` §1–§2 for
  before/after volume, coverage, durations and remaining flags.
- **No production Program uses these exercises**; published Programs are unaffected.

## 7. Release steps (each needs the owner's go-ahead)

1. Confirm both fingerprints (§2) and that this PR's final commit, CI and Codex review are clean.
2. Merge the PR and confirm the deployment (the app works on 170 and 177).
3. **Preflight** (read-only, immediately before): total 170, Bodyweight 56, id md5 `37a03cea…`, full-row
   fingerprint `4720d0db…`, Dumbbell Row aliases as listed, none of the seven ids or names present.
   Proceed only on an exact match.
4. Apply the exact file with `apply_migration`.
5. **Verify:** 177 / 59 / md5 `5b195d9c…`; the seven byte-exact; the alias on Dumbbell Bent-Over Row
   only; Dumbbell Row otherwise unchanged; the other 169 rows unchanged (full-row fingerprint of all rows
   except Dumbbell Row and the seven, compared with the preflight value); Programs, enrollments, workout
   history, PRs, favorites and progressions unchanged (counts and fingerprints as in Phase 3).
6. Verify deployed search (the alias and the new names), Swap for the 24 changed lists, equipment-free
   filtering, and that cached PWA pages keep working (the service worker caches no HTML, JS or data).
7. Follow-up PR: move the migration into `supabase/migrations` under its applied version, update the
   roadmap, history and architecture.

If anything differs, stop and report; recovery is never run without the owner's decision.

## 8. Gym Visual (5.1.6-L)

All seven join the one consolidated catalog-to-video list for the bulk order, flagged where a match may
not exist: Floor Dumbbell Pullover (may only exist as the bench version), Hamstring Walkout,
Band-Assisted Chin-Up, Negative Chin-Up (could reuse the chin-up demo with a slow-lowering note).
No order and no spending without approval.
