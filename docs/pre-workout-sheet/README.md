# Pre-workout sheet (Training Experience 2.0, QA-01)

**Status (2026-12-30):** built, not merged. The four lengths work today for Muscle Gain, the 90-Day Fat Loss
Blueprint and Glute Builder. The other Programs need two pending migrations. Home/Gym stays switched off.

One bottom sheet opens before every Program workout started from Home, a Program page or a link. Train keeps its length
buttons under Start and goes straight to the workout. It asks how long you have, where you are (when there is a
real choice), and shows exactly what will start. Nothing is created or timed until **Start Workout**.

| Read | For |
|---|---|
| [program-coverage.md](program-coverage.md) | Every Program at every weekly frequency and length (generated) |
| [gym-lengths.md](gym-lengths.md) | Muscle Gain, Fat Loss and Glute Builder: every corrected workout and weekly volume (generated) |
| [iphone-qa.md](iphone-qa.md) | What was seen on a real iPhone, what is still to check, and the short retest |
| [bodyweight-balance.md](bodyweight-balance.md) | Bodyweight Foundations has no pulling: evidence and options |
| [release.md](release.md) | Merge and database order, rollback, checks after release, iPhone checklist |
| [home-gym-readiness.md](home-gym-readiness.md) | What stands between Home/Gym and switching it on |
| [gym-duration-review.md](gym-duration-review.md) | The gym lengths against the older review in #181: hamstrings, mixed weeks, both timers (generated) |
| [unfinished-programs.md](unfinished-programs.md) | Home Fat Loss and the 18 advanced day-split workouts: what is missing and what to decide |
| `9-train-before-after.png` | Train's length buttons: live today, removed, restored |
| `1-` to `8-*.png` | The sheet at all four lengths, the exercise list, a small iPhone, and Home/Gym |

## Why Home Strength had no length choice

Missing Program data from a staged rollout. It is not a regression.

- The old picker appeared only when `program_routines.length_plan` was stored for that workout.
- Phase 4.3.9G stored plans for Muscle Gain, the Fat Loss Blueprint and Glute Builder. Home Strength, Bodyweight
  Foundations and the Advanced Programs never got theirs, so they showed only Start.
- There was a second gap: only the recommended card on Train had the picker. Home and the Program pages started at
  the usual length straight away, for every Program.
- Home/Gym was hidden because the adaptive pilot is off (`ADAPTIVE_EQUIPMENT_GATE = false`).

This comes from the code, the applied migrations and the design records. Production's migration list was read on 2026-12-30: none of
the pending training migrations is applied. Its rows were not read.

## Entry points

Every Program Start meets the same sheet, **on the page you are already on**. `workout.html` is still the only page that starts a workout:
Start on Home or a Program page hands it the confirmed choice once (`start-handoff.js`).

| Where | Before | Now |
|---|---|---|
| Home, Start Workout | Started at once, usual length | Sheet over Home |
| Train, Today (recommended) | Length buttons on the card | The same buttons, then straight to the workout. The sheet opens only if a place or equipment is still to choose |
| Train, Programs, then a Program page | Started at once, usual length | Sheet over that Program page |
| Another workout from a Program page | Started at once, usual length | Sheet over that Program page, and says it is an extra workout |
| A direct link or saved address | Started at once | Sheet over Train. Never starts by itself |
| Any of these with a workout already open | Opened that workout | Unchanged. No sheet, nothing rebuilt |
| Quick Session, My Workouts | Starts at once | Unchanged. They have no length versions to offer |

## What the sheet promises

- **What you see is what starts.** The sheet and Start build the workout with the same function. Start compares the
  two before saving. If the Program changed in between, nothing is saved and the sheet shows the new version.
- **Never longer than you asked for.** Older gym plans allowed two minutes over. That is no longer used.
- **Only real lengths.** A length that does not fit, or that repeats a shorter one, is crossed out with the reason.
- **Today only.** The saved length and equipment are never changed.
- **Closing it changes nothing.** The page behind it is the page you came from, at the same place, during the swipe too.
- **What you will need is named.** Benches, squat racks, pull-up bars and trap bars are listed, from the reviewed requirements in
  `exercise-requirements.js` (`gearFor`). An optional walk is called what the workout calls it: brisk walk or incline treadmill walk.

### Where you come back to

Found on a real iPhone on 2026-12-30 and fixed. There were two separate causes:

1. **Start on a Program page or Home loaded Train as a new page and opened the sheet there.** So Train Today was what you saw behind it.
   The sheet now opens on the page itself.
2. **Train never recorded which tab was open.** When iOS rebuilt Train on a swipe back, it opened on Today and applied the scroll
   position of the Programs tab. The tab is now part of the address. It adds no history entry, so Back still leaves Train.

| Do this | You get |
|---|---|
| Close the sheet (X, swipe, tap outside, Escape or Back) | The same page, workout and scroll position. Focus returns to Start |
| Let go of the swipe early | The sheet stays |
| Forward, or reload with the sheet open | The same workout, at the length you had picked |
| Back from a Program, or tap ← Programs | The Programs tab, where you left it |
| Back after starting | The page you started from, with no sheet |
| Reload, share or save the address used to start | Never starts a workout. The code in it works once, for two minutes, for the same person |

If the page cannot be sure (no connection, no access, or a workout already open), the tap opens `workout.html` as before, which has
all the checks and says what is wrong. The three older Program pages now go back to Programs, like the others, not to Home.

### If a Start is interrupted

| What happened | Result |
|---|---|
| Lost connection part-way | The sheet says so and stays open. Starting again finishes that same workout |
| The save arrived but the reply was lost, or arrives late | One workout. The repeat meets the same row |
| Trying again with another length | Replaced by the new choice where the database can remove it safely. Otherwise the first one opens, and the person is told |
| Two tabs | Only one can start at a time |
| Two phones in the same moment | One workout once `workout_session` (#243) is applied. Until then two are possible, as today |
| App closed part-way | The next open finishes saving the confirmed workout, unless a set was already logged |
| Could not check for an open workout | Nothing starts |

**No page code deletes a workout.** A half-saved one is removed only through #243's `workout_session`, only when every saved row
is still exactly what this Start wrote, and only if nothing changed since that check. On a database without it, or when the
answer is unclear, nothing is removed. `p6_3` (one-step Start) is still the better long-term fix.

## Program coverage

- **Live now, all four lengths:** Muscle Gain, 90-Day Fat Loss Blueprint, Glute Builder.
- **Proposed, all four lengths:** Home Strength, Bodyweight Foundations, Advanced Muscle, Advanced Fat Loss, and
  the two drafts (Bodyweight Fat Loss, Advanced Home Strength).
- **One exception:** Mobility & Recovery has no 90-minute version. It is complete at 60, and padding it would only
  add filler.
- **Home Fat Loss** has no workouts yet, so there is nothing to offer. See [unfinished-programs.md](unfinished-programs.md).
- **Places:** no Program has both a home and a gym version live. Each sheet says where its Program is trained.
  Equipment-free Programs stay equipment-free.
- **Longer sessions:** in the home and bodyweight Programs, much of the extra time at 90 minutes is an optional
  walk. These Programs keep to four sets an exercise, and the sheet shows the walk separately.
- **The walk limit is only a sanity check.** Walks run 8 to 30 minutes, are optional and are never at 30 minutes. The limit of one hour
  exists so that a one-step Start accepts them.
- **Honest times:** one timing model everywhere, counting both sides of one-sided exercises. In the three older gym Programs,
  108 of the 144 versions live today run past the length chosen, by up to 15 minutes. Here none do, in any Program.

## Database updates needed (not applied)

| File in `supabase/pending/` | What it does |
|---|---|
| `training_2_length_plans_live.sql` | Lengths for Home Strength, Bodyweight Foundations, Advanced Muscle, Advanced Fat Loss. Also removes one line telling people to add an unlogged walk, which is now the optional walk |
| `training_2_length_plans_drafts.sql` | The same for the two draft Programs |

Both stop without changing anything if a workout differs from the reviewed version, and both have a recovery file.
Apply them **after** this version of the app is live: the older app does not count both sides of an exercise.

`training_2_gym_length_versions.sql` keeps main lifts whole in the three older gym Programs (decision 2). The app live today ignores
it, so apply it **before** this version goes live.

`training_2_home_both_sides_plans.sql` is for Home/Gym only, which stays off. See [home-gym-readiness.md](home-gym-readiness.md).

## Owner decisions (2026-12-30)

1. **Lengths for four more Programs** (`training_2_length_plans_live.sql`): approved. Applying it is a release step.
2. **Corrected lengths for the three gym Programs** (`training_2_gym_length_versions.sql`): approved. Applying it is a release step.
   Main lifts keep today's sets in 142 of 144 versions.
3. **Home/Gym** stays off. See [home-gym-readiness.md](home-gym-readiness.md).
4. **#181** stays open until these lengths are checked live.
5. **Home Fat Loss draft #131** is not applied. Its replacement is outstanding in roadmap §10.15.

## Checking it

`node --test preview-navigation.test.js iphone-duration-evidence.test.js session-setup.test.js program-length-plans.test.js rep-range-flow.test.js workout-duration.test.js`

The last full check started every Program workout at every length, with and without bodyweight step-ups, and compared
the saved workout with the one shown.
