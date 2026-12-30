# Pre-workout sheet (Training Experience 2.0, QA-01)

**Status (2026-12-30):** built, not merged. The four lengths work today for Muscle Gain, the 90-Day Fat Loss
Blueprint and Glute Builder. The other Programs need two pending migrations. Home/Gym stays switched off.

One bottom sheet opens before every Program workout. It asks how long you have, where you are (when there is a
real choice), and shows exactly what will start. Nothing is created or timed until **Start Workout**.

| Read | For |
|---|---|
| [program-coverage.md](program-coverage.md) | Every Program at every weekly frequency and length (generated) |
| `1-` to `8-*.png` | The sheet at all four lengths, the exercise list, a small iPhone, and Home/Gym |

## Why Home Strength had no length choice

Missing Program data from a staged rollout. It is not a regression.

- The old picker appeared only when `program_routines.length_plan` was stored for that workout.
- Phase 4.3.9G stored plans for Muscle Gain, the Fat Loss Blueprint and Glute Builder. Home Strength, Bodyweight
  Foundations and the Advanced Programs never got theirs, so they showed only Start.
- There was a second gap: only the recommended card on Train had the picker. Home and the Program pages started at
  the usual length straight away, for every Program.
- Home/Gym was hidden because the adaptive pilot is off (`ADAPTIVE_EQUIPMENT_GATE = false`).

This comes from the code, the applied migrations and the design records. The live database was not read.

## Entry points

Every Program Start already went to `workout.html?program=&session=&mode=`, so all of them now meet the same sheet.

| Where | Before | Now |
|---|---|---|
| Home, Start Workout | Started at once, usual length | Sheet |
| Train, Today (recommended) | Length buttons on the card | Sheet, opened in place. The buttons are gone |
| Train, Programs, then a Program page | Started at once, usual length | Sheet |
| Another workout from a Program page | Started at once, usual length | Sheet, and says it is an extra workout |
| A direct link or saved address | Started at once | Sheet. Never starts by itself |
| Any of these with a workout already open | Opened that workout | Unchanged. No sheet, nothing rebuilt |
| Quick Session, My Workouts | Starts at once | Unchanged. They have no length versions to offer |

## What the sheet promises

- **What you see is what starts.** The sheet and Start build the workout with the same function. Start compares the
  two before saving. If the Program changed in between, nothing is saved and the sheet shows the new version.
- **Never longer than you asked for.** Older gym plans allowed two minutes over. That is no longer used.
- **Only real lengths.** A length that does not fit, or that repeats a shorter one, is crossed out with the reason.
- **Today only.** The saved length and equipment are never changed.
- **Closing it changes nothing.** You go back to the screen you came from.

### If a Start is interrupted

| What happened | Result |
|---|---|
| Lost connection part-way | The half-saved workout is removed and the sheet stays open to try again |
| The save arrived but the reply was lost | Trying again gives one workout, the one confirmed last |
| App closed part-way | The next open finishes saving the confirmed workout, unless a set was already logged |
| Could not check for an open workout | Nothing starts |

This works until `p6_3` (one-step Start in the database) is approved, which is still the better long-term fix.

## Program coverage

- **Live now, all four lengths:** Muscle Gain, 90-Day Fat Loss Blueprint, Glute Builder.
- **Proposed, all four lengths:** Home Strength, Bodyweight Foundations, Advanced Muscle, Advanced Fat Loss, and
  the two drafts (Bodyweight Fat Loss, Advanced Home Strength).
- **One exception:** Mobility & Recovery has no 90-minute version. It is complete at 60, and padding it would only
  add filler.
- **Home Fat Loss** has no workouts yet, so there is nothing to offer.
- **Places:** no Program has both a home and a gym version live. Each sheet says where its Program is trained.
  Equipment-free Programs stay equipment-free.
- **Longer sessions:** in the home and bodyweight Programs, much of the extra time at 90 minutes is an optional easy
  walk. These Programs keep to four sets an exercise, and the sheet shows the walk separately.
- **Known limit:** the three older gym Programs use the original time estimate, which does not count both sides of
  one-sided exercises. Their real time can run longer when those exercises are included.

## Database updates needed (not applied)

| File in `supabase/pending/` | What it does |
|---|---|
| `training_2_length_plans_live.sql` | Lengths for Home Strength, Bodyweight Foundations, Advanced Muscle, Advanced Fat Loss. Also removes one line telling people to add an unlogged walk, which is now the optional walk |
| `training_2_length_plans_drafts.sql` | The same for the two draft Programs |

Both stop without changing anything if a workout differs from the reviewed version, and both have a recovery file.
Apply them **after** this version of the app is live: the older app does not count both sides of an exercise.

## Decisions for the owner

1. **Apply the live length update.** Without it, Home Strength shows one length and says so.
2. **Muscle Gain at 30 minutes.** To stay within 30 minutes, five workouts take one set from a main lift, going from
   three sets to two: Barbell Row (Upper A and Full Body A), Romanian Deadlift (Lower B), Barbell Back Squat (Legs A)
   and Lat Pulldown (Full Body B). No exercise is dropped. PR #181 advised reviewing this week by week first. The
   alternative is to allow two minutes over.
3. **Home/Gym.** Ready in the sheet for Muscle Gain. Turning it on still needs its own approval and migrations.

## Checking it

`node --test session-setup.test.js program-length-plans.test.js rep-range-flow.test.js workout-duration.test.js`

The last full check started every Program workout at every length, with and without bodyweight step-ups, and compared
the saved workout with the one shown.
