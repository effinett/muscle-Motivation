# Home/Gym: activation readiness

**Status (2026-12-30): not ready. Keep `ADAPTIVE_EQUIPMENT_GATE = false`.** The two defects are fixed in code. What is left is
approvals, a trainer's look at the corrected plan, and one check on a real phone.

## Checked offline, with the switch on in tests only

| Check | Result |
|---|---|
| 13 home workouts × 128 equipment sets × 4 lengths × beginner and intermediate (13,312 builds) | All fit, with both sides of Dead Bug counted |
| Shown compared with started, full kit, every workout, length and level (104) | 104 match exactly, with today's stored plans and with the corrected one |
| No equipment selected | Refused with "Add the equipment you have today". Adding it back works |
| Changing equipment for one day | Never written to the profile |
| Weekly checks across day counts, kits and lengths (`benchmarks/muscle-gain-home-matrix.js`) | 5,120 of 5,120, and again with the beginner ramp |
| Gym chosen instead of Home | Today's gym workout, unchanged |

## Fixed

1. **Home Push and Pull at 90 minutes could not start.** They end with an optional walk stored in seconds (600 to 900), and
   `start_workout` (p6_3) and `workout-start.js` accepted at most 100. Both now accept up to 3,600, which is one hour. p6_3 is
   still not applied. The table has no upper limit, and today's Start already saves these walks.
2. **The home workouts counted one side of Dead Bug.** The timer now always counts both, and every home workout fits. With the
   plans stored today, though, 164 of the 256 3-day, 30-minute weeks would lose their only core exercise.
   `training_2_home_both_sides_plans.sql` corrects the length plan of one workout, Full Body B. Same exercises, same rest.

   Weekly working sets, today against the corrected timer and plan (5,120 home weeks, 2,280 change, most by one set):

| Weeks | What changes |
|---|---|
| 3 days × 30 min | Core kept in every week, and gained in 42 that had none. The shoulder press can go from 3 to 2 sets |
| 2 days × 60 min | A chest press is written in (4 to 7 weekly sets). Dead Bug goes from 3 to 2 sets |
| 60 and 90 min | Some weeks have one accessory exercise less, because Dead Bug takes its real time. Largest: back 13 to 10 (42 weeks), chest 10 to 7 (114), glutes 6 to 3 (80), calves 6 to 3 (54) |
| 45 min | Some weeks lose 1 or 2 sets, for example calves 4 to 2 (64 weeks) and shoulders 5 to 3 (52) |
| 2 days × 30 min with a band pulldown (42 of 256 weeks) | **No direct core exercise**, with or without the correction. It does not fit honestly beside the four main lifts |

   Every week: `docs/adaptive-programs-phase4-review.md`.

## Blockers

1. **A trainer's review of the corrected plan**, then your approval to apply `training_2_home_both_sides_plans.sql`. Apply it before
   switching Home/Gym on, and before publishing the home workouts: it refuses once they are published.
2. **Database approvals, in this order:** `workout_session_inactivity` (#243), `p6_1`, `p6_3`. `p6_2` before recording what exercises
   a person can do.
3. **Home workouts are stored privately.** Publishing them is its own approval.
4. **One real device check** of switching between Home and Gym, and of a second phone.

## Smaller items

- **The sheet on Home and the Program pages shows the gym version only.** Before switching on, give `session-open.js` the same `pilot`
  options `workout.html` uses. `preview-navigation.test.js` fails on the switch until this is done.
- **You will not see a Home/Gym choice in the app today, in any Program.** That is expected: the switch is off, and no published
  workout has two versions.
- When the one-step Start is refused, its message is a toast behind the open sheet. Show it in the sheet.
- The home data in these tests is the reviewed snapshot in the repository. The live rows were not read.
