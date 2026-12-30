# Home/Gym: activation readiness

**Status (2026-12-30): not ready. Keep `ADAPTIVE_EQUIPMENT_GATE = false`.** The two defects are fixed in code. What is left is
approvals, a trainer's look at the corrected plans, and one check on a real phone.

## Checked offline, with the switch on in tests only

| Check | Result |
|---|---|
| 13 home workouts × 128 equipment sets × 4 lengths × beginner and intermediate (13,312 builds) | All fit, with both sides of Dead Bug counted |
| Shown compared with started, full kit, every workout, length and level (104) | 104 match exactly, with today's stored plans and with the corrected ones |
| No equipment selected | Refused with "Add the equipment you have today". Adding it back works |
| Changing equipment for one day | Never written to the profile |
| Weekly checks across day counts, kits and lengths (`benchmarks/muscle-gain-home-matrix.js`) | 5,120 of 5,120, and again with the beginner ramp |
| Gym chosen instead of Home | Today's gym workout, unchanged |

## Fixed

1. **Home Push and Pull at 90 minutes could not start.** They end with an optional walk stored in seconds (600 to 900), and
   `start_workout` (p6_3) and `workout-start.js` accepted at most 100. Both now accept up to 3,600, which is one hour. p6_3 is
   still not applied. The table has no upper limit, and today's Start already saves these walks.
2. **The home workouts counted one side of Dead Bug.** The timer now always counts both. With the plans stored today, workouts
   fit but some 3-day, 30-minute weeks lose their only core exercise. `training_2_home_both_sides_plans.sql` corrects the length
   plans of Full Body B, Lower A and Legs A. Same exercises, same rest:

| Weeks | What changes |
|---|---|
| 3 days × 30 min | Core kept in every week. The shoulder press goes from 3 to 2 sets where the time is needed |
| 2 days × 60 min | A chest press is written in (4 to 7 weekly sets). Dead Bug goes from 3 to 2 sets |
| 45 min and up, other weeks | Mostly a set or two less where Dead Bug took the time. The largest is 13 to 10 weekly back sets, in 18 of 5,120 weeks |
| 2 days × 30 min with a band pulldown (42 of 256 weeks) | **No direct core exercise.** It does not fit honestly beside the four main lifts |

   Every week: `docs/adaptive-programs-phase4-review.md`.

## Blockers

1. **A trainer's review of those corrected plans**, then your approval to apply `training_2_home_both_sides_plans.sql`. Apply it before
   switching Home/Gym on, and before publishing the home workouts: it refuses once they are published.
2. **Database approvals, in this order:** `workout_session_inactivity` (#243), `p6_1`, `p6_3`. `p6_2` before recording what exercises
   a person can do.
3. **Home workouts are stored privately.** Publishing them is its own approval.
4. **One real device check** of switching between Home and Gym, and of a second phone.

## Smaller items

- When the one-step Start is refused, its message is a toast behind the open sheet. Show it in the sheet.
- The home data in these tests is the reviewed snapshot in the repository. The live rows were not read.
