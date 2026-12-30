# Home/Gym: activation readiness

**Status (2026-12-30): not ready. Keep `ADAPTIVE_EQUIPMENT_GATE = false`.** The choice itself works offline. One defect and
several approvals stand in the way.

## Checked offline, with the switch on in tests only

| Check | Result |
|---|---|
| 13 home workouts × 128 equipment sets × 4 lengths × beginner and intermediate (13,312 builds) | All fit the chosen length, timed with both sides counted |
| Shown compared with started, full kit, every workout, length and level (104) | 96 match exactly, 8 refused (blocker 1) |
| No equipment selected | Refused with "Add the equipment you have today". Adding it back works |
| Changing equipment for one day | Never written to the profile |
| Weekly checks across day counts, kits and lengths (`benchmarks/muscle-gain-home-matrix.js`) | 5,120 of 5,120, and again with the beginner ramp |
| Gym chosen instead of Home | Today's gym workout, unchanged |

## Blockers

1. **Home Push and Pull at 90 minutes cannot start.** `start_workout` (p6_3) and `workout-start.js` accept targets up to 100. These
   workouts end with a walk stored in seconds (600 to 900). The Start is refused and saves nothing. Fix: allow timed targets up to
   3,600 seconds in both, in the p6_3 work (#243 also edits that file). A test in `rep-range-flow.test.js` will fail when it is fixed.
2. **Database approvals, in this order:** `workout_session_inactivity` (#243), `p6_1`, `p6_3`. `p6_2` before recording what exercises
   a person can do.
3. **Home workouts are stored privately.** Publishing them is its own approval.
4. **One real device check** of switching between Home and Gym, and of a second phone.

## Smaller items

- When the one-step Start is refused, its message is a toast behind the open sheet. Show it in the sheet.
- The home data in these tests is the reviewed snapshot in the repository. The live rows were not read.
