# Home Fat Loss and the advanced day splits

What is missing, why, and what has to be decided first. Nothing here is applied, published or scheduled.

## Home Fat Loss: no workouts exist

- `schedules.js` lists Upper A, Lower A, Upper B and Lower B. No applied migration creates the Program or those workouts, so
  it is not for sale and nobody can open it. The gap is content, not a fault in the sheet.
- The only draft is in **#131** (four workouts, 22 exercises, never applied). Timed with today's timer, on the 60-minute warm-up:

| Workout | Minutes as written |
|---|---|
| Upper A | 38 |
| Lower A | 34 |
| Upper B | 36 |
| Lower B | 39 |

- The draft is older than two rules you set in December 2026, and meets neither: a separate, reviewed split for each number of
  training days (roadmap §10.15; the draft repeats one rotation from 2 to 6 days), and the requirements in
  `docs/home-fat-loss-exercise-requirements.md` (it has no vertical pull and no calf work, both listed there).

**Decided 2026-12-30:** #131 is not applied. The replacement is recorded in roadmap §10.15: a split for each day count, workouts that
meet the December requirements, a trainer's review, then the four lengths. Until then the Program stays hidden.

## The 18 advanced day-split workouts

Nine each for Advanced Muscle and Advanced Home Strength (Full Body A to C, Push, Pull and Legs A and B). They are already in the
database, private and unused (`20261125200034`). **#143** would schedule them at 2, 3, 5 and 6 days.

| Before #143 can go live | State |
|---|---|
| Fitness corrections to 15 of the 18 (**#221**, §6) | Direction approved 2026-12-30. No workout may run past its advertised length |
| Publishing the workouts. Until then a member's session would not load | Not prepared |
| Four lengths for each of the 18 | Not written. They must match the final workouts, so they come after the corrections |
| The schedule change itself (#143) | Ready, but goes last |

Two checks protect this. Switching on #143's schedule without length plans fails four tests in `program-length-plans.test.js`, and
the plan migrations refuse any workout that differs from the one they were written for.

**Five of the corrected workouts were too long.** The #221 review counted 40 seconds for each set. With both sides, setup and
changeovers, on the 60-minute warm-up:

| Program | Workout | Now | #221 corrections | Proposed |
|---|---|---|---|---|
| Advanced Muscle | Full Body B | 60 | **66** | 59 |
| Advanced Muscle | Legs B | 59 | **66** | 59 |
| Advanced Home Strength | Full Body C | **64** | **73** | 60 |
| Advanced Home Strength | Legs A | 58 | **64** | 58 |
| Advanced Home Strength | Legs B | 57 | **65** | 60 |

The proposal keeps the sets, reps and rest of the main lifts, and hamstring work in the 2-day week. It takes a set from some accessories and
swaps a few one-sided exercises for two-sided ones. It is [on #221](https://github.com/effinett/muscle-Motivation/pull/221#issuecomment-8211039868) for that branch's owner, with weekly volumes and a
patch.

This work is separate from #246, which does not need it: no split workout is scheduled. Order: agree the corrections on #221, apply them,
write the 18 length plans, publish, then merge #143.
