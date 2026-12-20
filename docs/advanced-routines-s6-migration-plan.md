# Advanced split Routines — §6 correction migration plan

**Status: PLAN ONLY.** No SQL is drafted, no migration exists and nothing is applied. No Routine is published and no schedule
changes. `schedules.js` is untouched. Every activation flag stays OFF.

The owner approved the §6 corrections for implementation planning on 2026-12-18 (PR #221). That approval covers this plan
only. The targeted production read, drafting the SQL, applying it, QA certification, publishing Routines and
switching schedules each need their own approval (gates G-A to G-G, §7).

Source of the prescriptions:
- `CORRECTIONS` in `benchmarks/advanced-day-splits-review.js`;
- the applied migration `20261125200034_phase_439l_advanced_day_splits.sql`, the before state;
- fitness rationale in `docs/advanced-day-splits-review.md` §6.

The §7 amendment to the approved 4-day sessions is a **separate** plan (`docs/advanced-routines-s7-migration-plan.md`).
This plan never touches the four approved sessions (`upper_a`, `lower_a`, `upper_b`, `lower_b`).

## 1. Scope — exactly 15 rows of `public.workout_templates`, column `exercises` only

All 15 are private, platform-owned split Routines created by `20261125200034`. None is scheduled today: `schedules.js` maps
every frequency to the four approved sessions. So **no member's current prescription changes** when this migration applies.
The change reaches members only after publication (G-F) and the separate schedule switch (G-G).

Fingerprint = `md5(exercises::text)` of the stored jsonb. These values come from the repo: they were computed in a
disposable PostgreSQL 16 and are pinned by `advanced-day-splits.test.js`. The targeted read-only production read
(gate G-A) must confirm them **before** any SQL is drafted (G-B).

| # | Program · session | Routine id | before md5 | after md5 |
|---|---|---|---|---|
| 1 | Advanced Muscle · Pull A | `79d414a7-2e26-5383-92b0-2d216c30dbd0` | `66d50e716f1546c00650db4e27d02895` | `3c246500e752e9e3c4518d3304a74891` |
| 2 | Advanced Muscle · Pull B | `a20e2b1a-99a2-5fa6-9c7f-4a0e8e82e604` | `9c244dfe5e6c2eb06c90c247e265b626` | `3bfa687a2a8bb22cd2e18505a00f23f1` |
| 3 | Advanced Muscle · Legs B | `98e1bccf-e51f-5a7c-a767-34ad099a703d` | `a58ae1d6cc3b15ca646c4c7d5f6ff440` | `512f113756c625f6d32b324250d0a24a` |
| 4 | Advanced Muscle · Push A | `f8fe141d-8a98-57ff-a07f-35bf1852b722` | `91eb9abb579bcc2e4f972011b8464c64` | `17fb34bcd433d06f7873acce7f688050` |
| 5 | Advanced Muscle · Push B | `3f9989e8-4dcb-5200-a8b3-cbf94ec03419` | `b702485a30df82c569d184ca5667275e` | `a1a4ae6f5e75d8060eb0441fcef06953` |
| 6 | Advanced Muscle · Full B | `7db84bd1-cf4c-5615-a2c1-909f3a5b94d6` | `bad47965b26374490c0f2bee73de8bad` | `abcd659c46e2fce4c857316509077760` |
| 7 | Advanced Muscle · Full A | `0f35b09a-09ba-5a66-9e71-e4a5ddbcd4a5` | `542b6830ca18cac1b3c7369bf493b205` | `3080f4214adf479251146a0ba5d53ce8` |
| 8 | Advanced Home Strength · Push A | `fa7db7e9-3506-5c95-bc6a-1964f6488641` | `5b27cffb45f062a765bed39c7efe10f7` | `411a65751917aea26f0834a63d0076ea` |
| 9 | Advanced Home Strength · Push B | `be33c67a-3fa3-514c-92a8-f6b909fb34df` | `8eca81df21b1f88fca835530e65efda8` | `bb51d4d894d81d5d886db7ecfafe4276` |
| 10 | Advanced Home Strength · Pull A | `16aa8ea2-e97f-5034-95e2-aa6d031e4131` | `58cfa10fce754ebf53a6b3b3548b38d8` | `7c58e8cc88627509cff6252c8b70d7f1` |
| 11 | Advanced Home Strength · Pull B | `13533226-f909-50da-897b-0e8f490df3f7` | `184827edb10c4bab733abaab4da5b49d` | `a0609067fc5d65117261826c6944144d` |
| 12 | Advanced Home Strength · Legs A | `ec6bc93d-d377-5364-83a2-2825c3f6f818` | `eda37ae14c704999c3e76337e09d742a` | `a69e16d0fa9b3a5cf2e73a1da8f1a598` |
| 13 | Advanced Home Strength · Legs B | `52ce5ecb-c586-5c58-b8cc-2ffc4897ceb1` | `a215d936d59b1b3cbf09e9dadd59454a` | `3542fe4075ca3f4c9d0357894843fe49` |
| 14 | Advanced Home Strength · Full B | `9573ea74-3676-5908-ac98-e728fe943859` | `dfa8285ebd1c3d489ac76df86dee3d42` | `c36a072c8734136506377243f21178d1` |
| 15 | Advanced Home Strength · Full C | `f8f14840-5568-51c2-905f-ec7118d4c7b3` | `06ed78054e8d295f9a1866b71b4b061d` | `3b81a63d1110d136874ec3b9383d4190` |

These rows are **not** changed:
- the split Routines `full_c` and `legs_a` (Advanced Muscle) and `full_a` (Advanced Home Strength);
- all eight approved 4-day sessions;
- every `programs`, `program_routines`, `workouts`, `workout_exercises` and `workout_sets` row.

Production is never asked to prove this; that would read member data. It is demonstrated on synthetic data
(§5), and the production statement can only touch the named ids (§4).

## 2. Before → after prescriptions

`sets × reps_low–reps_high / rest_sec`. Every added exercise is an existing catalog row: `exercise_id` is taken from the catalog
by name and is never free text. Each object keeps the stored key order `name, sets, reps_low, reps_high, notes, rest_sec,
exercise_id`. Unchanged exercises keep their stored object byte for byte, including `notes`.

### Advanced Muscle

| Session | Before | After |
|---|---|---|
| Pull A | Conventional Deadlift 3×4–6/180 · Pull-Up 4×6–10/120 · Barbell Row 3×6–10/120 · Face Pull 3×12–15/60 · Barbell Curl 3×8–12/75 · Hammer Curl 2×10–12/60 | **Seated Cable Row 3×8–12/90** · Pull-Up 4 · Barbell Row 3 · Face Pull 3 · Barbell Curl 3 · *(Hammer Curl removed)* |
| Pull B | Lat Pulldown 4 · Chest-Supported Row 3 · Single-Arm Cable Row 3 · Reverse Pec Deck 3 · Incline Dumbbell Curl 3 · Cable Curl 2×12–15/60 | same · *(Cable Curl removed)* |
| Legs B | Hack Squat 4 · Hip Thrust 3 · Bulgarian Split Squat 3 · Seated Leg Curl 3 · Leg Extension 3 · Seated Calf Raise 4 · Cable Crunch 3 | Hack Squat 4 · Hip Thrust 3 · **Romanian Deadlift 3×8–10/120** · Bulgarian Split Squat 3 · Seated Leg Curl 3 · Leg Extension 3 · Seated Calf Raise 4 · Cable Crunch 3 |
| Push A | Bench Press 4 · Overhead Press 3 · Incline Dumbbell Press 3 · Cable Lateral Raise 3 · Skull Crusher 3 · Rope Pushdown 2×12–15/60 | same · **Pec Deck 3×10–15/60** in place of Rope Pushdown |
| Push B | Incline Bench Press 4 · Machine Shoulder Press 3×8–12/90 · Cable Fly 3 · Lateral Raise 4×12–20/45 · Close-Grip Bench Press 3 · Overhead Cable Triceps Extension 3×10–15/60 | Incline Bench Press 4 · **Machine Chest Press 3×8–12/90** · Cable Fly 3 · Lateral Raise **3** · Close-Grip Bench Press 3 · Overhead Cable Triceps Extension **2** |
| Full A | Barbell Back Squat 4 · Bench Press 4 · Barbell Row 3 · Romanian Deadlift 3×8–10/120 · Lateral Raise 3 · Hammer Curl 2 · Tricep Pushdown 2 | same · **Lying Leg Curl 3×10–12/75** in place of Romanian Deadlift |
| Full B | Conventional Deadlift 3 · Overhead Press 3 · Pull-Up 4 · Bulgarian Split Squat 3 · Incline Dumbbell Press 3 · Leg Curl 3 · Hanging Leg Raise 3 | same · **Standing Calf Raise 3×10–15/60** after Leg Curl |

### Advanced Home Strength

| Session | Before | After |
|---|---|---|
| Push A | Push-Up 4 · Dumbbell Shoulder Press 4 · Band Chest Press 3 · Lateral Raise 4×12–15/45 · Overhead Tricep Extension 3 · Triceps Kickback 2×12–15/45 | same · Lateral Raise **3** · **Dumbbell Floor Press 3×8–12/75** in place of Triceps Kickback |
| Push B | Pike Push-Up 4 · Decline Push-Up 4 · Arnold Press 3×8–12/75 · Band Lateral Raise 3 · Front Raise 2×12–15/45 · Band Triceps Extension 3 | Pike Push-Up 4 · Decline Push-Up 4 · **Dumbbell Fly 3×10–15/60** · Band Lateral Raise 3 · Band Triceps Extension 3 · *(Front Raise removed)* |
| Pull A | Dumbbell Row 4 · Band Row 4 · Rear Delt Fly 3 · Band Pull-Apart 3 · Dumbbell Shrug 3 · Bicep Curl 3 · Hammer Curl 2 | Dumbbell Row 4 · Band Row 4 · Rear Delt Fly 3 · Dumbbell Shrug 3 · Bicep Curl 3 · *(Band Pull-Apart, Hammer Curl removed)* |
| Pull B | Dumbbell Row 4 · Band Pull-Apart 4 · Rear Delt Fly 3 · Superman 3 · Concentration Curl 3 · Band Bicep Curl 2 | Dumbbell Row 4 · Band Pull-Apart **2** · Rear Delt Fly 3 · Superman 3 · Concentration Curl 3 · **Standing Dumbbell Calf Raise 3×12–20/45** *(Band Bicep Curl removed)* |
| Legs A | Goblet Squat 4 · Dumbbell RDL 4 · Reverse Lunge 3 · Single-Leg Glute Bridge 3 · Standing Hip Abduction 3 · Lying Leg Raise 3 | same · **Standing Dumbbell Calf Raise 3×12–20/45** after Standing Hip Abduction |
| Legs B | Dumbbell Squat 4 · Single-Leg RDL 3 · Split Squat 3 · Single-Leg Hip Thrust 3 · Lateral Lunge 3 · Reverse Crunch 3 | same · **Single-Leg Dumbbell Calf Raise 3×10–15/45** ("Reps are per leg.") after Lateral Lunge |
| Full B | Walking Lunge 3 · Single-Leg RDL 3×8–12/75 · Dumbbell Shoulder Press 4 · Band Row 4 · Band Chest Press 3 · Hammer Curl 3 · Overhead Tricep Extension 3 | Walking Lunge 3 · **Hamstring Walkout 3×8–12/60** · … · Overhead Tricep Extension 3 · **Standing Dumbbell Calf Raise 3×12–20/45** |
| Full C | Dumbbell Squat 4 · Single-Leg Hip Thrust 3 · Decline Push-Up 4 · Dumbbell Row 4 · Arnold Press 3 · Rear Delt Fly 3 · Side Plank 3 | same · **Single-Leg Dumbbell Calf Raise 3×10–15/45** ("Reps are per leg.") after Rear Delt Fly |

## 3. Weekly volume, frequency and recovery (repo-derived; `node benchmarks/advanced-day-splits-review.js`)

**How sets are counted.** Weighted sets count a primary muscle at 1.0 and a secondary muscle at 0.5. Shoulder sets are split
into three: direct (presses and raises), rear delts, and indirect front-delt work from horizontal pressing at 0.5.

The weekly figures assume the **proposed split schedule** (2 = Full A/B, 3 = Full A/B/C, 4 = approved Upper/Lower,
5 = Upper A/Lower A/Push B/Pull B/Legs B, 6 = PPL×2). Until G-G, that schedule is not live.

| Program · days | Chest | Shoulders (direct / rear / indirect) | Hamstrings | Biceps | Triceps | Calves | Back-to-back hinge days | Session min |
|---|---|---|---|---|---|---|---|---|
| AM 2 | 7 (2×) | 6 / 0 / 3.5 | 9 (2×) | 5.5 | 7 | – → **3 (1×)** | 1 → **0** | 53 / 58 |
| AM 3 | 10 (3×) | 9 / 0 / 5 | 9 (2×) | 8.5 | 8.5 | 3 → **6 (2×)** | 1 → **0** | 53 / 58 / 46 |
| AM 4 | approved week, unchanged | 6 / 3 / 4 | 9 | 10 | 11.5 | 7 (2×) | 0 | 50 / 46 / 43 / 39 |
| AM 5 | 12.5 → **15.5** | 13 → **9** / 3 / 5.5 → 7 | 9 → **12 (2×)** | 13.5 → 11.5 | 16 → 15 | 8 (2×) | 0 | 50 / 46 / 38 / 30 / 53 |
| AM 6 | 15.5 → **21.5** | 13 → **9** / 6 / 7 → 8.5 | 12 (3× → **2×**) | 18.5 → **16** | 19.5 → **16.5** | 8 (2×) | 1 → **0** | 43 / 36 / 46 / 38 / 30 / 53 |
| Home 2 | 7 (2×) | unchanged | 7 (2×) | 7 | 8.5 | – → **3 (1×)** | 1 → **0** | 41 / 44 |
| Home 3 | 11 (3×) | unchanged | 7 (2×) | 9 | 12 | – → **6 (2×)** | 1 → **0** | 41 / 44 / 48 |
| Home 4 | approved week, unchanged (chest 9, **1×**; calves none — §7) | | 8.5 | 10 | 13 | – | 0 | 34 / 29 / 34 / 32 |
| Home 5 | 13 → **16** | weighted 24 → **17** | 9 | 12 → 10 | 15 → 13.5 | – → **6 (2×)** | 0 | 34 / 29 / 30 / 27 / 39 |
| Home 6 | 13 → **19** | weighted 35 → **24**; direct 20 → **14**; rear delts 13 → 8 | 10 | 16 → 12 | 19 → 17 | – → **9 (3×)** | 0 | 36 / 28 / 41 / 30 / 27 / 39 |

These are all `advanced-day-splits.test.js` assertions:
- no back-to-back hamstring hinge at 2, 3, 5 or 6 days, including across the week boundary at 2–3 days;
- chest ≥ each arm at 5–6 days;
- direct shoulder work lower at 5–6 days, with rear delts still trained;
- home calves at 2, 3, 5 and 6 days, twice a week at 3, 5 and 6;
- every session ≤ 60 min.

**Recovery.**
- Heavy hinges now never fall on consecutive days. At 5–6 days, Advanced Muscle hinges on Legs A (Romanian Deadlift) and
  Legs B (Romanian Deadlift), three days apart; Pull A rows instead of deadlifting.
- At 2–3 days, Full B keeps the single heavy hinge and Full A curls instead.
- Calf raises are low systemic cost (45–60 s rest) and are placed after the main lower-body work.

**Equipment.**
- Advanced Muscle additions: Seated Cable Row (cable), Romanian Deadlift (barbell), Pec Deck and Machine Chest Press
  (machine), Lying Leg Curl (machine), Standing Calf Raise (machine). All are already in the Program's full-gym equipment
  set.
- Home additions: Dumbbell Floor Press, Dumbbell Fly, Standing and Single-Leg Dumbbell Calf Raise (dumbbell) and Hamstring
  Walkout (bodyweight). The Program's set stays Band / Bodyweight / Dumbbell; the equipment test asserts this.
- The calf raises are already in the dumbbell pool (`exercise-requirements.js`), so no pool change is needed.

**Duration.** The longest session is Advanced Muscle Full B at 58 min, and every session stays ≤ 60. The
`workout-duration.js` length plans are unaffected: `length_plan` is not part of this change. Any session with a length plan
must be re-checked in QA certification (G-E) so that essentials and minimum sets still hold.

**Progression.**
- `progression.js` keys history by exercise identity. A **replaced** exercise (e.g. Seated Cable Row) starts with no history
  for that member: the first session shows no load suggestion, exactly as for any new exercise.
- A **removed** exercise keeps its history; it just stops being prescribed.
- A **set-count change** (Lateral Raise 4 → 3, Overhead Cable Triceps Extension 3 → 2, Band Pull-Apart 4 → 2) alters only the
  prescription. `analyze()` compares completed sets against the stored prescription snapshot of each workout, so earlier
  sessions are judged against what they prescribed then.
- Weights never transfer across a swap (`exercise-substitution.js` invariant), and the same holds here.

## 4. Guard design (independent review 2026-12-18, #221 comment 7852566930)

The production SQL is **not drafted**: drafting is gate G-B, after the targeted read (G-A). The design below
is demonstrated with synthetic data by `benchmarks/s6s7-synthetic.js`. That file is test material, never a
migration and never a draft (owner approval as test material, 2026-12-20).

**What production is asked, and only that.** Every production query names the 15 Routine ids in §1, their
`program_routines` links, their two Programs and the catalog exercise ids they use. The plan no longer contains:
- a whole-table template fingerprint, which would have read member-owned templates;
- counts of `workouts`, `workout_exercises`, `workout_sets` or any other member table, which observe member
  data and change concurrently;
- a table lock.

**Locks and time bounds.** The transaction starts with:
- `SET LOCAL lock_timeout = '2s'`;
- `SET LOCAL statement_timeout = '15s'`;
- `SET LOCAL idle_in_transaction_session_timeout = '30s'`.

It then takes **row locks only**:
- `FOR UPDATE` on the named Routines, in id order;
- `FOR SHARE` on their link rows, the two Program rows and the named catalog rows.

Member tables are never read or locked. A member's open transaction on their own rows does not block it. A
lock held on a named row makes it fail after about 2 s, with nothing written (both demonstrated, §5).

**Preconditions.** Each is on named rows, with the expected values taken from G-A, and any failure aborts with
nothing written:
- **M1 Routine metadata:** each id exists, `user_id` is the platform owner, `is_platform`,
  `visibility = 'private'`, and `name` is as read.
- **M2 Links:** each Routine is linked exactly once, to its Program and `session_key`.
- **M3 Variants:** no `program_routine_variants` row references a named Routine or its link.
- **M4 Programs:** each Program's `status` is as read. For Advanced Home Strength the repo says `draft`, and G-A
  must confirm it.
- **M5 Catalog:** every exercise id in the target JSON exists with the stored name.

**State machine (named rows only).**
- **FRESH:** all 15 rows are in the before state. Update `WHERE id = … AND exercises = <before>` and require
  exactly 15 affected ids.
- **REPLAY:** all 15 are already in the after state. Write nothing; `updated_at` is unchanged.
- **Abort:** anything else (a mix, or an unknown state), naming the counts.
- **Post-write checks:** after state, and still private.

**Rollback** is a separate recovery block with the same locks, timeouts and M1–M5. It runs only while every
row is still in the after state **and** M1–M4 still hold. In particular it is refused once a Routine is
published (members may have seen it) and refused for a row edited after the apply, which is never
overwritten. Once publication (G-F) or the schedule switch (G-G) has happened, rollback is a product decision,
not this script.

**History preservation.** Only the named rows' `exercises` and `updated_at` change.
- Logged workouts keep their immutable `workouts.prescription` snapshot, their `workout_exercises` and
  `workout_sets` rows, and their `template_id`.
- No row is deleted (`program_routines.routine_id` is ON DELETE RESTRICT).
- No applied migration is edited.

The synthetic DB proves all of this (§5). Production is never asked.

## 5. Synthetic verification — RUN (2026-12-18)

`bash benchmarks/test-s6s7-synthetic.sh` (exit 0) uses a throwaway local PostgreSQL 16. Its tables are copied
from `supabase/schema/current-schema.sql`; its synthetic owner and members and 3 logged workouts are synthetic.
For both plans it checks:
- **Abort cases**, each refused with every template row byte-identical:
  - a published Routine;
  - another owner;
  - a renamed Routine;
  - an extra link;
  - a variant;
  - a changed Program status;
  - a renamed catalog exercise;
  - a row in neither state.
- **FRESH** applies exactly the plan's rows while a synthetic member holds locks on their own template and
  inserts a workout (not blocked). The resulting fingerprints equal §1 of this document.
- **Unrelated rows and history** (other templates, every link, Program, variant and catalog row, the named
  rows' metadata, all workouts, exercises and sets) are md5-identical before and after apply and rollback.
  **This is computed in the synthetic DB only.**
- **REPLAY** writes nothing.
- **A lock held on a named row** gives `lock_timeout` after about 2 s, with nothing written.
- **Rollback** is refused after publication and after a later edit, and otherwise restores the before
  fingerprints.
- **Static check:** the generated blocks reference no table lock and no member table.

`advanced-day-splits.test.js` (run by `npm run verify`) pins the 17 ids and every before/after fingerprint to
the plan documents, and checks that no migration file exists for either plan.

## 6. Publication and schedule-switch order, compatible with published-only RLS

Facts from the code:
- **Published-only RLS** (`20260826022902`): a member can read a platform Routine only when
  `visibility = 'published'` and it is linked to a Program they are entitled to. For a membership, the Program
  must itself be `published`.
- **Only scheduled sessions show.** `program.html` and the workout launcher resolve only the schedule's keys
  (`ProgramPage.resolveWeek`: "extras never render"). A scheduled key that is unreadable fails closed
  (`missing`): the Program cannot load.

So **the schedule must never name a key before its Routine is published.** A published but unscheduled
Routine is not shown. The only safe order:

1. **G-D apply.** The rows stay private; no member sees any change.
2. **G-E isolated QA certification.** A QA project and Preview (the #218 QA boundary), synthetic accounts only.
   Covers:
   - duration;
   - length plans;
   - first-session progression;
   - Swap and the equipment filter;
   - every surface showing only the scheduled sessions;
   - device checks.

   **No member exposure before it passes.** The QA project does not exist yet; creating it is a separate owner
   decision.
3. **G-F publish** the certified Routines. They are still invisible, because no schedule names them; certification
   re-checks this.
4. **G-G schedule switch.** A separate PR changes `schedules.js`, with member remapping (`docs/advanced-day-splits-review.md` §4). All adaptive flags
   stay OFF unless separately approved.
5. **Reverse order for any undo:** revert the schedule first. Unpublish only after no installed client can still
   hold the new schedule (service-worker update).

## 7. Gates — each a separate owner decision, in this order

| Gate | Decision | Needs |
|---|---|---|
| G-A | **Targeted read-only production read**, named rows only: for the 15 ids, `id, user_id, is_platform, visibility, name, md5(exercises::text)`; their link rows (`id, program_id, session_key`) and the existence of any variant for them; the two Programs' `status`; the named catalog exercises' `id, name`. No member table, no count over any table | Owner authorization |
| G-B | **Draft the production SQL** from this design and the values G-A returned. If G-A differs from §1, stop and report | G-A |
| G-C | Run the synthetic harness against the drafted SQL; independent review | G-B |
| G-D | Apply to production (rows stay private) | G-C, owner approval |
| G-E | Isolated QA certification on synthetic data (§6 step 2) | G-D; a QA project (separate decision) |
| G-F | Publish the split Routines | G-E |
| G-G | Schedule switch and member remap (separate PR), flags OFF | G-F |

The §7 plan is independent of this one: neither is a precondition of the other.

**Still recorded, not changed:** the approved 4-day Home week trains chest as a primary target once a week
(Upper A: Push-Up and Band Chest Press, 9 weighted sets). This plan changes no approved session.
