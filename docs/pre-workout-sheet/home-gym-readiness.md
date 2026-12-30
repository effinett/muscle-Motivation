# Home/Gym: activation readiness

**Status (2026-12-30): not ready. Keep `ADAPTIVE_EQUIPMENT_GATE = false`.** The choice itself works offline. Two defects and
several approvals stand in the way.

## Checked offline, with the switch on in tests only

| Check | Result |
|---|---|
| 13 home workouts × 128 equipment sets × 4 lengths × beginner and intermediate (13,312 builds) | All fit by their own timing, which misses one side of Dead Bug (blocker 2) |
| Shown compared with started, full kit, every workout, length and level (104) | 96 match exactly, 8 refused (blocker 1) |
| No equipment selected | Refused with "Add the equipment you have today". Adding it back works |
| Changing equipment for one day | Never written to the profile |
| Weekly checks across day counts, kits and lengths (`benchmarks/muscle-gain-home-matrix.js`) | 5,120 of 5,120, and again with the beginner ramp |
| Gym chosen instead of Home | Today's gym workout, unchanged |

## Blockers

1. **Home Push and Pull at 90 minutes cannot start.** `start_workout` (p6_3) and `workout-start.js` accept targets up to 100. These
   workouts end with a walk stored in seconds (600 to 900). The Start is refused and saves nothing.
   **Recommended fix:** raise that limit to 3,600 in both. It is only a sanity check: the table itself has no upper limit, and today's
   Start already saves these walks. Tried on a throwaway copy: all 104 home Starts work, and the only checks that
   change are the two that say 101 is refused (one in the p6_3 suite, one in `workout-start.test.js`). It changes the function's fingerprint, so it belongs in the p6_3 review. #243 also edits that file.
2. **The stored home workouts count one side of Dead Bug.** The live Programs are corrected in #246; these are not, because correcting
   them changes reviewed workouts. In a trial some 45 and 60-minute weeks lost their calf work. They need new plans and a review.
3. **Database approvals, in this order:** `workout_session_inactivity` (#243), `p6_1`, `p6_3`. `p6_2` before recording what exercises
   a person can do.
4. **Home workouts are stored privately.** Publishing them is its own approval.
5. **One real device check** of switching between Home and Gym, and of a second phone.

## Smaller items

- When the one-step Start is refused, its message is a toast behind the open sheet. Show it in the sheet.
- The home data in these tests is the reviewed snapshot in the repository. The live rows were not read.
