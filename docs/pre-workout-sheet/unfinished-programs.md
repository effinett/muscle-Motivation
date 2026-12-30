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

**Recommendation:** do not apply #131. Decide the split for each day count, have the workouts written to the December requirements
and reviewed by a trainer, then add the four lengths with the same method as Home Strength. Until then the Program stays hidden.

## The 18 advanced day-split workouts

Nine each for Advanced Muscle and Advanced Home Strength (Full Body A to C, Push, Pull and Legs A and B). They are already in the
database, private and unused (`20261125200034`). **#143** would schedule them at 2, 3, 5 and 6 days.

| Before #143 can go live | State |
|---|---|
| Fitness corrections to 15 of the 18 (**#221**, §6) | Proposed, waiting for your decision |
| Publishing the workouts. Until then a member's session would not load | Not prepared |
| Four lengths for each of the 18 | Not written. They must match the final workouts, so they come after the corrections |
| The schedule change itself (#143) | Ready, but goes last |

Two checks protect this. Switching on #143's schedule without length plans fails four tests in `program-length-plans.test.js`, and
the plan migrations refuse any workout that differs from the one they were written for.

**New finding for the #221 review.** That review estimated every corrected workout at 60 minutes or less, with 40 seconds for each
set. Timed with both sides, setup and changeovers, on the 60-minute warm-up, five are longer:

| Program | Workout | Now | With the #221 corrections |
|---|---|---|---|
| Advanced Muscle | Full Body B | 60 | **66** |
| Advanced Muscle | Legs B | 59 | **66** |
| Advanced Home Strength | Full Body C | **64** | **73** |
| Advanced Home Strength | Legs A | 58 | **64** |
| Advanced Home Strength | Legs B | 57 | **65** |

They still work at 90 minutes. A 60-minute version would have to give something up, which is worth knowing before approving them.

**Recommendation:** decide the #221 corrections first. Then the 18 length plans can be written once, for the final workouts, and
released with the publishing step. Merging #143 before that would break sessions at 2, 3, 5 and 6 days.
