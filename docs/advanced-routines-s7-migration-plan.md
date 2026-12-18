# Advanced Home Strength approved 4-day sessions — §7 calf amendment migration plan

**Status: PLAN ONLY.** No SQL is drafted, no migration exists and nothing is applied. Nothing is published, `schedules.js` is
untouched, and every activation flag stays OFF.

On 2026-12-18 the owner approved §7 for implementation planning, **separately from §6** (PR #221). The owner's words: this
is not authorization to modify the live approved sessions. Drafting, applying, publishing and certification each need
their own approval (gates G7-A to G7-E).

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
- are private Routines of a **hidden draft** Program (`status = 'draft'`), so **no member is prescribed them today**;
- carry fingerprints that are repo-derived (disposable PostgreSQL 16), which an owner-approved read-only production read
  must confirm.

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
- **Today** `schedules.js` rotates the four approved sessions at every frequency (2–6 days). If this applied before any
  schedule change and the Program were later published, calves would appear in the rotation at **every** frequency, not
  only at 4 days.
- **Under the proposed split schedule** (G-D of the §6 plan), Lower A/Lower B run only at 4 days, and Lower A also runs at
  5 days.

The owner should decide the order of the §7 apply and the §6 schedule activation with this in mind.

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

**Duration.** Both sessions stay well under 60 min. Any `length_plan` on these Routines must be re-checked in certification:
the raise is accessory work, never an essential.

**Progression.** The raises start with no history for each member, so the first session shows no load suggestion. No
existing exercise, set count or rest changes, so `progression.js` behaves exactly as before for every other exercise.

## 4. Migration guard (to be drafted only after G7-A)

The structure matches the §6 plan, scoped to these 2 rows.

**Preconditions:**
- **P1** `LOCK TABLE workout_templates, program_routines, programs IN SHARE ROW EXCLUSIVE MODE`.
- **P2** Owner check:
  - both ids are `is_platform`, `visibility = 'private'`, and linked by exactly `2aa09068-…` and `b541102c-…`;
  - Program `2ab5945b-…` is `draft`. If it is no longer a draft, abort: publication changes who is affected, so the owner
    must re-decide.
- **P3** FRESH / byte-identical REPLAY / abort on the per-row md5.
- **P4** Whole-table fingerprint of every other `workout_templates` row, plus counts of published platform Routines,
  `program_routines`, `workouts`, `workout_exercises` and `workout_sets`. All must be unchanged after the write.
- **P5** Both `exercise_id`s exist in `public.exercises` with matching names.

**Write.** `UPDATE … SET exercises = <after>, updated_at = now() WHERE id = … AND md5(exercises::jsonb::text) = <before>`,
asserting exactly one row each. Afterwards run V1 (after md5), V2 (still private) and V3 (P4 unchanged).

**Idempotence.** The REPLAY branch writes nothing.

**Rollback** is a separately approved recovery. It restores the before JSON only while both rows still match the after
md5, with the same guards.

**History preservation.** Only `exercises`/`updated_at` change. Logged workouts keep their immutable prescription
snapshots and set rows. No applied migration is edited.

## 5. Synthetic verification (planned)

A harness, `benchmarks/test-s7-approved-calves.sh`, runs against a disposable PostgreSQL 16 with the repo migrations and
synthetic data. It asserts:
- FRESH applies, with the after md5 above;
- replay is a no-op;
- each of these aborts with nothing written: a pre-edited row; one row before and one after; a published row; the
  Program set to `published`; a missing catalog id;
- an unrelated template edit is caught by P4;
- a synthetic logged Lower A workout keeps its prescription;
- rollback restores, and refuses after an edit.

A unit test will pin the after JSON to `applyAmendments()` output byte for byte.

## 6. Gates — each a separate owner decision

| Gate | Decision | Blocked on |
|---|---|---|
| G7-A | Draft the SQL and harness (repo only) | Owner approval of this plan |
| G7-B | Read-only production read confirming both before fingerprints and draft status | G7-A |
| G7-C | Apply to production | G7-B, harness green, independent review; ordering against the §6 schedule activation decided |
| G7-D | Publication of Advanced Home Strength and its Routines (published-only RLS) | Separate, unchanged gate; not implied by G7-C |
| G7-E | Device certification of Lower A/Lower B (duration, length plan, first-session progression, Swap) | G7-C and before G7-D |
