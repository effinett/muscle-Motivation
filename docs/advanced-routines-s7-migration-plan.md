# Advanced Home Strength approved 4-day sessions — §7 calf amendment migration plan

**Status: PLAN ONLY.** No SQL is drafted, no migration exists and nothing is applied. Nothing is published, `schedules.js` is
untouched, and every activation flag stays OFF.

On 2026-12-18 the owner approved §7 for implementation planning, **separately from §6** (PR #221). The owner's words: this
is not authorization to modify the live approved sessions. The targeted read, drafting, applying, QA certification,
Routine publication and Program publication each need their own approval (gates G7-A to G7-G, §7).

Source:
- `APPROVED_AMENDMENTS` in `benchmarks/advanced-day-splits-review.js`;
- the applied migration `20261118005437_phase_439l_advanced_drafts.sql`, the before state;
- rationale in `docs/advanced-day-splits-review.md` §7.

The §6 split-Routine corrections are a separate plan (`docs/advanced-routines-s6-migration-plan.md`). The two migrations are
independent: either may apply without the other, and neither one's guard reads the other's rows as a precondition.

## 1. Scope — exactly 2 rows of `public.workout_templates`, column `exercises` only

| Session | Routine id | Program link | before md5 | after md5 |
|---|---|---|---|---|
| Lower A | `838e1a79-ea9f-5a66-acdb-7d2d694e016f` | `2aa09068-dc50-51bb-a930-c584df9dfe4e` | `03147e1fafdd9421381bba172046c46b` | `b46561977121801e36df48083247d8a5` |
| Lower B | `51201e11-d0a6-5e38-a635-1cab473215a0` | `b541102c-9929-514e-a58c-b0d020539780` | `909a026e4c9be6b98b116bf21494b2a3` | `9184ce668d1ead420f0f45aa1d9b14d6` |

Both rows:
- are approved sessions of Advanced Home Strength (`2ab5945b-5436-5024-ad96-8bed32c2c572`);
- are private Routines of a Program that the repository's applied migrations leave as a **hidden draft**
  (`status = 'draft'`). If production matches, no member is prescribed them today. Production status is unverified
  until the targeted read G7-A (§6);
- carry fingerprints that come from the repo (disposable PostgreSQL 16, pinned by `advanced-day-splits.test.js`).
  G7-A must confirm them **before** any SQL is drafted (G7-B).

**Not changed:**
- Upper A, Upper B;
- every Advanced Muscle and Advanced Fat Loss approved session;
- all 18 split Routines;
- all history tables.

**Explicitly not addressed here: the recorded 4-day Home chest-frequency finding.** Chest is a primary target once a
week (Upper A only: Push-Up and Band Chest Press, 9 weighted sets), and it stays open and recorded. Changing Upper A or Upper B to fix it would need its
own owner decision. This plan alters no other approved session.

## 2. Before → after

| Session | Before | After |
|---|---|---|
| Lower A | Walking Lunge 4×8–12/90 · Single-Leg Romanian Deadlift 3×8–12/75 · Goblet Squat 3×12–15/75 · Single-Leg Glute Bridge 3×10–15/60 · Lying Leg Raise 3×10–15/45 | same, with **Standing Dumbbell Calf Raise 3×12–20/45** (`74914ea0-30e3-4852-91a2-194763d810f2`) inserted after Single-Leg Glute Bridge |
| Lower B | Dumbbell Squat 4×10–15/90 · Dumbbell Romanian Deadlift 4×8–12/90 · Lateral Lunge 3×8–12/75 · Standing Hip Abduction 3×15–20/45 · Side Plank 3×20–40/45 | same, with **Single-Leg Dumbbell Calf Raise 3×10–15/45** (`58a46efc-d166-47be-8b9e-2b26211e2e59`, notes "Reps are per leg.") inserted after Standing Hip Abduction |

Existing exercise objects stay byte-identical. The new objects use the stored key order `name, sets, reps_low, reps_high,
notes, rest_sec, exercise_id`.

## 3. Volume, frequency, recovery, equipment, duration, progression

**Which members are affected depends on the schedule.**
- **Today** `schedules.js` rotates the four approved sessions at every frequency (2–6 days). If the Program is published
  on this schedule, calves appear in the rotation at **every** frequency, not only at 4 days.
- **Under the proposed split schedule** (G-G of the §6 plan), Lower A/Lower B run only at 4 days, and Lower A also runs
  at 5 days.

The resolved order is in §6.

| Home · days (split schedule) | Calves before | Calves after | Lower A / Lower B min |
|---|---|---|---|
| 4 | none | **6 sets, 2×** | 29 → 34 / 32 → 36 |
| 5 (with §6) | 6, 2× | **9, 3×** | Lower A 34 |
| 2, 3, 6 | unchanged (these days do not use Lower A/B) | — | — |

Other muscles are unchanged. In the 4-day week:
- chest 9 (1×), shoulders 13, hamstrings 8.5, glutes 16.5, quads 14, core 9;
- calves add no indirect volume to other groups (catalog `secondary_muscles` is empty for both raises).

**Recovery.** Calf raises are low systemic cost. They follow the main lower-body work and come before core, and add 45 s
rests. Lower A and Lower B are not on consecutive days in the 4-day rotation.

**Equipment.** Both raises are Dumbbell rows already in the equipment-free/dumbbell pool (`exercise-requirements.js`). The
Program's equipment set stays Band / Bodyweight / Dumbbell.

**Duration.** Both sessions stay well under 60 min. Any `length_plan` on these Routines must be re-checked in QA certification (G7-E):
the raise is accessory work, never an essential.

**Progression.** The raises start with no history for each member, so the first session shows no load suggestion. No
existing exercise, set count or rest changes, so `progression.js` behaves exactly as before for every other exercise.

## 4. Guard design (independent review 2026-12-18, #221 comment 7852566930)

The production SQL is **not drafted**: drafting is gate G7-B, after the targeted read (G7-A). The design below
is demonstrated with synthetic data by `benchmarks/s6s7-synthetic.js`. That file is test material, never a
migration and never a draft (owner approval as test material, 2026-12-20).

**What production is asked, and only that.** Every production query names the 2 Routine ids in §1, their
`program_routines` links, their Program and the catalog exercise ids they use. The plan no longer contains:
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
- `FOR SHARE` on their link rows, the Program row and the named catalog rows.

Member tables are never read or locked. A member's open transaction on their own rows does not block it. A
lock held on a named row makes it fail after about 2 s, with nothing written (both demonstrated, §5).

**Preconditions.** Each is on named rows, with the expected values taken from G7-A, and any failure aborts with
nothing written:
- **M1 Routine metadata:** each id exists, `user_id` is the platform owner, `is_platform`,
  `visibility = 'private'`, and `name` is as read.
- **M2 Links:** each Routine is linked exactly once, to its Program and `session_key`.
- **M3 Variants:** no `program_routine_variants` row references a named Routine or its link.
- **M4 Programs:** each Program's `status` is as read. For Advanced Home Strength the repo says `draft`, and G7-A
  must confirm it.
- **M5 Catalog:** every exercise id in the target JSON exists with the stored name.

**State machine (named rows only).**
- **FRESH:** all 2 rows are in the before state. Update `WHERE id = … AND exercises = <before>` and require
  exactly 2 affected ids.
- **REPLAY:** all 2 are already in the after state. Write nothing; `updated_at` is unchanged.
- **Abort:** anything else (a mix, or an unknown state), naming the counts.
- **Post-write checks:** after state, and still private.

**Rollback** is a separate recovery block with the same locks, timeouts and M1–M5. It runs only while every
row is still in the after state **and** M1–M4 still hold. In particular it is refused once a Routine is
published (members may have seen it) and refused for a row edited after the apply, which is never
overwritten. Once publication (G7-F) has happened, rollback is a product decision,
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

## 6. Sequencing, publication and member impact (resolves the review's §7 items)

**Who is affected today.**
- In the repository's applied migrations, Advanced Home Strength is a **hidden draft** (`status = 'draft'`), and
  its four approved Routines are private.
- Under published-only RLS no member can read them: a membership requires a published Program, and no one owns
  the `advanced_home_strength` product.
- So, **if production matches the repository, no member is prescribed Lower A or Lower B today.** That is
  unverified until the targeted read G7-A. If G7-A finds the Program published or a Routine published, M4/M1
  abort, and the owner re-decides: the change would then alter live members' prescriptions.

The earlier wording ("live 4-day members") is corrected here and in `docs/advanced-day-splits-review.md` §7.

**Order against §6.** There is no data dependency in either direction; neither guard reads the other plan's rows.
Recommended order:
1. **G7-D apply before any publication of Advanced Home Strength**, so no member ever receives the calf-less
   version and no prescription changes mid-Program.
2. Then:
   - if the Program is published on **today's schedule**, the four approved sessions rotate at every frequency
     and calves are trained twice per four-session rotation;
   - if the §6 schedule switch happens first or later, the split-schedule table in §3 applies.

**Safe publication order (published-only RLS).** The Program page resolves only scheduled keys and fails closed on
an unreadable one:
1. **G7-E isolated QA certification** on synthetic data, a QA project and Preview. No member exposure before it
   passes. The QA project does not exist yet; creating it is a separate decision.
2. **G7-F publish** all four approved Routines. They stay unreadable while the Program is a draft.
3. **G7-G Program publication** (roadmap 4.3.9-L), a separate decision. Never publish the Program while a
   scheduled Routine is private.

## 7. Gates — each a separate owner decision, in this order

| Gate | Decision | Needs |
|---|---|---|
| G7-A | **Targeted read-only production read**, named rows only: for the 2 ids, `id, user_id, is_platform, visibility, name, md5(exercises::text)`; their links; whether any variant references them; the Program's `status`; the 2 catalog exercises' `id, name`. No member table, no count | Owner authorization |
| G7-B | **Draft the production SQL** from this design and the G7-A values. Stop if they differ from §1 | G7-A |
| G7-C | Synthetic harness on the drafted SQL; independent review | G7-B |
| G7-D | Apply (rows stay private) | G7-C, owner approval |
| G7-E | Isolated QA certification on synthetic data | G7-D; a QA project |
| G7-F | Publish the four approved Routines | G7-E |
| G7-G | Advanced Home Strength Program publication (4.3.9-L) | G7-F |
