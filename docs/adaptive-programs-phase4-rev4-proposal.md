# Phase 4 revision 4 proposal: never over the selected length (Muscle Gain home)

> **Generated** by `node benchmarks/muscle-gain-home-rev4-proposal.js --write`. **For the owner's approval.** Approved 2026-12-06, subject to the owner's final review of the
> coverage and volume trade-offs (§1, §3; the hamstring week first). Revision 4 is what p5_4 embeds; revision 5 follows it.
> Owner decision 2026-12-06 (PR #173, option B): never exceed the selected estimated duration; re-author the
> affected 30- and 45-minute plans prioritising essential movements, appropriate rest and weekly muscle
> coverage, without forcing volume or movement patterns into a workout to satisfy a benchmark. Revision 3
> remains reproducible with `generate({ revision: 3 })` for this comparison only. Ability gating applies to every experience level in both revisions (engine, 2026-12-06).
> **Recalculated 2026-12-30:** the timer now counts Dead Bug on both sides, so both columns differ slightly from the ones
> approved on 2026-12-06. Revision 5 (`docs/adaptive-programs-phase4-review.md` §3) corrects the plans for it.

## 1. Result

| | Revision 3 (≤ 2 min over) | Revision 4 (never over) |
|---|---|---|
| Hard checks, full volume | 4864 / 5120 | 5120 / 5120 |
| Hard checks, beginner ramp | — | 5120 / 5120 |
| Weeks with a session past the chosen length | 3397 | 0 |
| Longest overrun | 2 min | 0 min |
| Weeks with review triggers | 3691 | 4785 |

Review triggers by kind (weeks flagged; a trigger is for review, not a failure):

| Trigger | Rev 3 | Rev 4 | Change |
|---|---|---|---|
| coverage core | 0 | 248 | +248 |
| coverage isolation | 42 | 0 | -42 |
| coverage lunge | 0 | 128 | +128 |
| coverage vertical_pull | 2880 | 2880 | — |
| coverage vertical_push | 0 | 112 | +112 |
| excess Chest session_direct | 64 | 64 | — |
| excess Chest week_direct | 64 | 64 | — |
| excess Core week_direct | 448 | 448 | — |
| recovery Back back_to_back | 40 | 92 | +52 |
| recovery Biceps session_sets | 24 | 24 | — |
| recovery Chest session_sets | 64 | 64 | — |
| recovery Shoulders session_sets | 0 | 256 | +256 |
| volume Back | 1380 | 2186 | +806 |
| volume Biceps | 288 | 954 | +666 |
| volume Calves | 528 | 470 | -58 |
| volume Chest | 192 | 192 | — |
| volume Core | 48 | 518 | +470 |
| volume Glutes | 0 | 252 | +252 |
| volume Hamstrings | 0 | 1472 | +1472 |
| volume Quads | 448 | 776 | +328 |
| volume Shoulders | 112 | 944 | +832 |
| volume Triceps | 0 | 496 | +496 |

Volume flags by session length (a flag = a muscle below its review ratio of the gym week built the same way):

| Length | Rev 3 | Rev 4 |
|---|---|---|
| 30 min | 288 | 2696 |
| 45 min | 676 | 1954 |
| 60 min | 300 | 1468 |
| 90 min | 1732 | 2142 |

**Reading it.** Revision 3 used up to 2 minutes past the length to keep one more accessory; revision 4
trims it, so most new flags are an accessory muscle (triceps, calves, quads isolation, core) a little below
the gym week at 30–60 minutes. The 2- and 3-day 30-minute plans lower selected per-session floors
to two sets to retain hamstring work; all applicable floors are enforced and rest is
unchanged. The gym comparison week is built with the same 2-minute tolerance as the live gym plans, so part
of each gap is the gym week itself running over; the separate gym review (§4) would narrow it.

## 2. What changes in the workouts

Every session whose exercises or sets differ between the revisions, for the reference kit (C) and
dumbbells only (A), beginner and intermediate. Rest, exercise choice and order are unchanged; only what
the length plan trims to fit differs. Estimated minutes in brackets. Full-body examples here use
the three-day frequency; the two-day short-week correction is reviewed separately in
`docs/adaptive-programs-short-week-correction.md`.

| Length | Session | Kit | Level | Revision 3 | Revision 4 |
|---|---|---|---|---|---|
| 30 | full_b | C (reference kit) | beginner | Bulgarian Split Squat ×2, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Dead Bug ×2 (32) | Bulgarian Split Squat ×2, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3 (26) |
| 30 | full_b | C (reference kit) | intermediate | Bulgarian Split Squat ×2, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Dead Bug ×2 (32) | Bulgarian Split Squat ×2, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3 (26) |
| 30 | full_c | C (reference kit) | beginner | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Slider Leg Curl ×2 (30) | Goblet Squat ×2, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×2, Dumbbell Romanian Deadlift ×2, Standing Dumbbell Calf Raise ×2 (30) |
| 30 | full_c | C (reference kit) | intermediate | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Slider Leg Curl ×2 (30) | Goblet Squat ×2, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2 (29) |
| 30 | full_c | A (dumbbells only) | beginner | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Hamstring Walkout ×2 (30) | Goblet Squat ×2, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×2, Dumbbell Romanian Deadlift ×2, Standing Dumbbell Calf Raise ×2 (30) |
| 30 | full_c | A (dumbbells only) | intermediate | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Hamstring Walkout ×2 (30) | Goblet Squat ×2, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (30) |
| 30 | upper_a | C (reference kit) | beginner | Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Dumbbell Shoulder Press ×2, Band Lat Pulldown ×2 (31) | Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Lat Pulldown ×2 (27) |
| 30 | upper_a | C (reference kit) | intermediate | Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Dumbbell Shoulder Press ×2, Band Lat Pulldown ×2 (31) | Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Lat Pulldown ×2 (27) |
| 30 | lower_a | C (reference kit) | beginner | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Slider Leg Curl ×2, Dead Bug ×2 (30) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Dead Bug ×2 (26) |
| 30 | lower_a | A (dumbbells only) | beginner | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Hamstring Walkout ×2, Dead Bug ×2 (30) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Dead Bug ×2 (26) |
| 30 | lower_a | A (dumbbells only) | intermediate | Dumbbell Squat ×3, Dumbbell Romanian Deadlift ×3, Hamstring Walkout ×2, Dead Bug ×2 (30) | Dumbbell Squat ×3, Dumbbell Romanian Deadlift ×3, Dead Bug ×2 (26) |
| 30 | upper_b | C (reference kit) | beginner | Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×4, Band Lat Pulldown ×2, Lateral Raise ×2 (32) | Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Lat Pulldown ×2, Lateral Raise ×2 (30) |
| 30 | upper_b | C (reference kit) | intermediate | Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×4, Band Lat Pulldown ×2, Lateral Raise ×2 (32) | Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Lat Pulldown ×2, Lateral Raise ×2 (30) |
| 30 | lower_b | C (reference kit) | beginner | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Glute Bridge ×2 (30) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Standing Dumbbell Calf Raise ×2 (30) |
| 30 | lower_b | C (reference kit) | intermediate | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Dumbbell Hip Thrust ×2 (30) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Standing Dumbbell Calf Raise ×2 (30) |
| 30 | lower_b | A (dumbbells only) | beginner | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Glute Bridge ×2 (30) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Standing Dumbbell Calf Raise ×2 (29) |
| 30 | lower_b | A (dumbbells only) | intermediate | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Single-Leg Glute Bridge ×2 (31) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Standing Dumbbell Calf Raise ×2 (29) |
| 30 | push_a | A (dumbbells only) | beginner | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2, Triceps Kickback ×2 (32) | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2 (25) |
| 30 | push_a | A (dumbbells only) | intermediate | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2, Triceps Kickback ×2 (32) | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2 (25) |
| 30 | pull_a | A (dumbbells only) | beginner | Dumbbell Bent-Over Row ×4, Rear Delt Fly ×3, Floor Dumbbell Pullover ×2, Bicep Curl ×3 (31) | Dumbbell Bent-Over Row ×4, Rear Delt Fly ×2, Floor Dumbbell Pullover ×2, Bicep Curl ×3 (29) |
| 30 | pull_a | A (dumbbells only) | intermediate | Dumbbell Bent-Over Row ×4, Rear Delt Fly ×3, Floor Dumbbell Pullover ×2, Bicep Curl ×3 (31) | Dumbbell Bent-Over Row ×4, Rear Delt Fly ×2, Floor Dumbbell Pullover ×2, Bicep Curl ×3 (29) |
| 30 | legs_a | C (reference kit) | beginner | Goblet Squat ×3, Dumbbell Romanian Deadlift ×2, Slider Leg Curl ×2, Dead Bug ×2 (26) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×2, Bulgarian Split Squat ×2, Dead Bug ×2 (29) |
| 30 | legs_a | A (dumbbells only) | beginner | Goblet Squat ×3, Dumbbell Romanian Deadlift ×2, Hamstring Walkout ×2, Dead Bug ×2 (27) | Goblet Squat ×3, Dumbbell Romanian Deadlift ×2, Walking Lunge ×2, Dead Bug ×2 (28) |
| 30 | push_b | A (dumbbells only) | beginner | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2, Triceps Kickback ×2 (31) | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2 (24) |
| 30 | push_b | A (dumbbells only) | intermediate | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2, Triceps Kickback ×2 (31) | Dumbbell Floor Press ×3, Dumbbell Shoulder Press ×3, Lateral Raise ×2 (24) |
| 30 | pull_b | A (dumbbells only) | beginner | Dumbbell Bent-Over Row ×4, Dumbbell Row ×2, Rear Delt Fly ×2, Bicep Curl ×3 (31) | Dumbbell Bent-Over Row ×4, Dumbbell Row ×2, Rear Delt Fly ×2, Bicep Curl ×2 (29) |
| 30 | pull_b | A (dumbbells only) | intermediate | Dumbbell Bent-Over Row ×4, Dumbbell Row ×2, Rear Delt Fly ×2, Bicep Curl ×3 (31) | Dumbbell Bent-Over Row ×4, Dumbbell Row ×2, Rear Delt Fly ×2, Bicep Curl ×2 (29) |
| 30 | legs_b | C (reference kit) | beginner | Goblet Squat ×3, Glute Bridge ×3, Walking Lunge ×2, Slider Leg Curl ×2 (30) | Goblet Squat ×3, Glute Bridge ×2, Dumbbell Romanian Deadlift ×2, Standing Dumbbell Calf Raise ×2 (27) |
| 30 | legs_b | C (reference kit) | intermediate | Goblet Squat ×3, Dumbbell Hip Thrust ×3, Walking Lunge ×2, Slider Leg Curl ×2 (30) | Goblet Squat ×3, Dumbbell Hip Thrust ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2 (26) |
| 30 | legs_b | A (dumbbells only) | beginner | Goblet Squat ×3, Glute Bridge ×3, Walking Lunge ×2, Hamstring Walkout ×2 (31) | Goblet Squat ×3, Glute Bridge ×2, Dumbbell Romanian Deadlift ×2, Standing Dumbbell Calf Raise ×2 (27) |
| 30 | legs_b | A (dumbbells only) | intermediate | Goblet Squat ×3, Single-Leg Glute Bridge ×3, Walking Lunge ×2, Hamstring Walkout ×2 (32) | Goblet Squat ×3, Single-Leg Glute Bridge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (28) |
| 45 | full_b | C (reference kit) | beginner | Bulgarian Split Squat ×3, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Dumbbell Romanian Deadlift ×2, Dead Bug ×3 (43) | Bulgarian Split Squat ×3, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Lateral Raise ×3, Dead Bug ×3 (45) |
| 45 | full_b | A (dumbbells only) | beginner | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Dumbbell Romanian Deadlift ×3, Lateral Raise ×2, Dead Bug ×3 (47) | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Lateral Raise ×3, Dead Bug ×3 (42) |
| 45 | full_b | A (dumbbells only) | intermediate | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Dumbbell Romanian Deadlift ×3, Lateral Raise ×2, Dead Bug ×3 (47) | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Dumbbell Romanian Deadlift ×2, Lateral Raise ×2, Dead Bug ×3 (44) |
| 45 | full_c | C (reference kit) | beginner | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Slider Leg Curl ×3, Farmer Carry ×3 (45) | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×2, Dumbbell Romanian Deadlift ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2 (41) |
| 45 | full_c | C (reference kit) | intermediate | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Slider Leg Curl ×3, Farmer Carry ×3 (45) | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×2, Band Pull-Apart ×2, Slider Leg Curl ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2 (45) |
| 45 | full_c | A (dumbbells only) | beginner | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Hamstring Walkout ×3, Farmer Carry ×3 (45) | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×2, Dumbbell Romanian Deadlift ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2 (41) |
| 45 | full_c | A (dumbbells only) | intermediate | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Hamstring Walkout ×3, Farmer Carry ×3 (45) | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×2, Hamstring Walkout ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2 (41) |
| 45 | upper_a | A (dumbbells only) | beginner | Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Shoulder Press ×3, Bicep Curl ×2, Triceps Kickback ×2 (46) | Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Shoulder Press ×2, Bicep Curl ×2, Triceps Kickback ×2 (44) |
| 45 | upper_a | A (dumbbells only) | intermediate | Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Shoulder Press ×3, Bicep Curl ×2, Triceps Kickback ×2 (46) | Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Shoulder Press ×2, Bicep Curl ×2, Triceps Kickback ×2 (44) |
| 45 | lower_a | C (reference kit) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Reverse Lunge ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (47) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Reverse Lunge ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (43) |
| 45 | lower_a | C (reference kit) | intermediate | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×3, Reverse Lunge ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (47) | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×3, Reverse Lunge ×2, Slider Leg Curl ×2, Dead Bug ×3 (42) |
| 45 | lower_a | A (dumbbells only) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Reverse Lunge ×2, Hamstring Walkout ×2, Dead Bug ×3 (43) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Reverse Lunge ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (43) |
| 45 | upper_b | C (reference kit) | beginner | Incline Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Band Lat Pulldown ×3, Lateral Raise ×2, Hammer Curl ×2, Overhead Tricep Extension ×2 (46) | Incline Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Band Lat Pulldown ×3, Lateral Raise ×2, Overhead Tricep Extension ×2 (42) |
| 45 | upper_b | C (reference kit) | intermediate | Incline Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Band Lat Pulldown ×3, Lateral Raise ×2, Hammer Curl ×2, Overhead Tricep Extension ×2 (46) | Incline Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Band Lat Pulldown ×3, Lateral Raise ×2, Overhead Tricep Extension ×2 (42) |
| 45 | lower_b | C (reference kit) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Glute Bridge ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2 (46) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Glute Bridge ×3, Standing Dumbbell Calf Raise ×2 (45) |
| 45 | lower_b | C (reference kit) | intermediate | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Dumbbell Hip Thrust ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2 (45) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Dumbbell Hip Thrust ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2 (42) |
| 45 | lower_b | A (dumbbells only) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Glute Bridge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (45) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Glute Bridge ×3, Standing Dumbbell Calf Raise ×2 (43) |
| 45 | lower_b | A (dumbbells only) | intermediate | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Single-Leg Glute Bridge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (46) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Single-Leg Glute Bridge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (44) |
| 45 | pull_a | C (reference kit) | beginner | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Band Pull-Apart ×3, Dumbbell Pullover ×3, Bicep Curl ×3 (46) | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Band Pull-Apart ×3, Dumbbell Pullover ×2, Bicep Curl ×3 (44) |
| 45 | pull_a | C (reference kit) | intermediate | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Band Pull-Apart ×3, Dumbbell Pullover ×3, Bicep Curl ×3 (46) | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Band Pull-Apart ×3, Dumbbell Pullover ×2, Bicep Curl ×3 (44) |
| 45 | legs_a | C (reference kit) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (46) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (42) |
| 45 | legs_a | C (reference kit) | intermediate | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (46) | Dumbbell Squat ×3, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×2, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (43) |
| 45 | legs_a | A (dumbbells only) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (46) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (44) |
| 45 | legs_a | A (dumbbells only) | intermediate | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (46) | Dumbbell Squat ×3, Dumbbell Romanian Deadlift ×3, Walking Lunge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (43) |
| 45 | pull_b | C (reference kit) | beginner | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Row ×2, Rear Delt Fly ×3, Incline Dumbbell Curl ×3 (46) | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Row ×2, Rear Delt Fly ×2, Incline Dumbbell Curl ×3 (44) |
| 45 | pull_b | C (reference kit) | intermediate | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Row ×2, Rear Delt Fly ×3, Incline Dumbbell Curl ×3 (46) | Band Lat Pulldown ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Row ×2, Rear Delt Fly ×2, Incline Dumbbell Curl ×3 (44) |
| 45 | legs_b | C (reference kit) | beginner | Goblet Squat ×4, Glute Bridge ×4, Walking Lunge ×3, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2 (44) | Goblet Squat ×4, Glute Bridge ×4, Walking Lunge ×2, Dumbbell Romanian Deadlift ×3, Standing Dumbbell Calf Raise ×2 (45) |
| 45 | legs_b | A (dumbbells only) | beginner | Goblet Squat ×4, Glute Bridge ×4, Walking Lunge ×3, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (45) | Goblet Squat ×4, Glute Bridge ×4, Walking Lunge ×2, Dumbbell Romanian Deadlift ×3, Standing Dumbbell Calf Raise ×2 (45) |
| 45 | legs_b | A (dumbbells only) | intermediate | Goblet Squat ×4, Single-Leg Glute Bridge ×4, Walking Lunge ×3, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (45) | Goblet Squat ×4, Single-Leg Glute Bridge ×4, Walking Lunge ×2, Hamstring Walkout ×2, Standing Dumbbell Calf Raise ×2 (43) |
| 60 | full_a | C (reference kit) | beginner | Goblet Squat ×4, Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×3, Band Triceps Extension ×3 (60) | Goblet Squat ×4, Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×2, Band Triceps Extension ×3 (58) |
| 60 | full_a | C (reference kit) | intermediate | Dumbbell Squat ×4, Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×3, Band Triceps Extension ×3 (60) | Dumbbell Squat ×4, Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×2, Band Triceps Extension ×3 (58) |
| 60 | full_a | A (dumbbells only) | beginner | Goblet Squat ×4, Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×2, Triceps Kickback ×3 (61) | Goblet Squat ×4, Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×2, Triceps Kickback ×2 (58) |
| 60 | full_a | A (dumbbells only) | intermediate | Dumbbell Squat ×4, Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×2, Triceps Kickback ×3 (61) | Dumbbell Squat ×4, Dumbbell Floor Press ×4, Dumbbell Bent-Over Row ×4, Dumbbell Romanian Deadlift ×3, Bicep Curl ×2, Triceps Kickback ×2 (58) |
| 60 | full_b | C (reference kit) | beginner | Bulgarian Split Squat ×3, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Dumbbell Romanian Deadlift ×3, Lateral Raise ×3, Dead Bug ×3 (52) | Bulgarian Split Squat ×3, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Lateral Raise ×3, Dead Bug ×3, Chest-Supported Dumbbell Row ×3 (53) |
| 60 | full_b | A (dumbbells only) | beginner | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Dumbbell Romanian Deadlift ×3, Lateral Raise ×3, Dead Bug ×3, Dumbbell Row ×3 (59) | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Lateral Raise ×3, Dead Bug ×3, Dumbbell Row ×3 (53) |
| 60 | full_c | C (reference kit) | beginner | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Slider Leg Curl ×3, Farmer Carry ×3, Dumbbell Romanian Deadlift ×3 (52) | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Dumbbell Romanian Deadlift ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2, Band Lat Pulldown ×3 (58) |
| 60 | full_c | C (reference kit) | intermediate | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Slider Leg Curl ×3, Farmer Carry ×3, Dumbbell Romanian Deadlift ×3 (52) | Goblet Squat ×3, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Slider Leg Curl ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2, Dumbbell Romanian Deadlift ×3 (56) |
| 60 | full_c | A (dumbbells only) | beginner | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Hamstring Walkout ×3, Farmer Carry ×3, Dumbbell Romanian Deadlift ×3 (53) | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Dumbbell Romanian Deadlift ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2, Bicep Curl ×3 (57) |
| 60 | full_c | A (dumbbells only) | intermediate | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Hamstring Walkout ×3, Farmer Carry ×3, Dumbbell Romanian Deadlift ×3 (53) | Goblet Squat ×3, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Hamstring Walkout ×3, Farmer Carry ×3, Standing Dumbbell Calf Raise ×2, Dumbbell Romanian Deadlift ×3 (57) |
| 60 | upper_a | C (reference kit) | beginner | Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Band Pull-Apart ×3, Bicep Curl ×2, Band Triceps Extension ×3 (62) | Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Band Pull-Apart ×3, Bicep Curl ×2, Band Triceps Extension ×2 (60) |
| 60 | upper_a | C (reference kit) | intermediate | Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Band Pull-Apart ×3, Bicep Curl ×2, Band Triceps Extension ×3 (62) | Dumbbell Press ×4, Chest-Supported Dumbbell Row ×4, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Band Pull-Apart ×3, Bicep Curl ×2, Band Triceps Extension ×2 (60) |
| 60 | lower_a | C (reference kit) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Slider Leg Curl ×2, Band Leg Extension ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (61) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Band Leg Extension ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (57) |
| 60 | lower_a | C (reference kit) | intermediate | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Slider Leg Curl ×2, Band Leg Extension ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (61) | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Slider Leg Curl ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (54) |
| 60 | lower_a | A (dumbbells only) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3 (61) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3 (57) |
| 60 | lower_a | A (dumbbells only) | intermediate | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3 (61) | Dumbbell Squat ×4, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (56) |
| 60 | lower_b | C (reference kit) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Glute Bridge ×3, Slider Leg Curl ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (61) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Glute Bridge ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (56) |
| 60 | lower_b | C (reference kit) | intermediate | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Dumbbell Hip Thrust ×3, Slider Leg Curl ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (61) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Dumbbell Hip Thrust ×3, Slider Leg Curl ×3, Standing Dumbbell Calf Raise ×4 (55) |
| 60 | lower_b | A (dumbbells only) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Glute Bridge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (61) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Glute Bridge ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (54) |
| 60 | legs_a | C (reference kit) | beginner | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Slider Leg Curl ×3, Band Leg Extension ×2, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (59) | Goblet Squat ×4, Dumbbell Romanian Deadlift ×3, Bulgarian Split Squat ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×2, Dead Bug ×3 (57) |
| 60 | legs_a | A (dumbbells only) | beginner | Goblet Squat ×5, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3 (58) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×3, Walking Lunge ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3 (59) |
| 60 | legs_b | C (reference kit) | beginner | Goblet Squat ×4, Glute Bridge ×4, Walking Lunge ×3, Slider Leg Curl ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×2 (58) | Goblet Squat ×4, Glute Bridge ×4, Walking Lunge ×3, Dumbbell Romanian Deadlift ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×2 (59) |
| 60 | legs_b | C (reference kit) | intermediate | Goblet Squat ×4, Dumbbell Hip Thrust ×4, Walking Lunge ×3, Slider Leg Curl ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×4 (61) | Goblet Squat ×4, Dumbbell Hip Thrust ×4, Walking Lunge ×3, Slider Leg Curl ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×2 (57) |
| 60 | legs_b | A (dumbbells only) | beginner | Goblet Squat ×5, Glute Bridge ×4, Walking Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (61) | Goblet Squat ×4, Glute Bridge ×4, Walking Lunge ×3, Dumbbell Romanian Deadlift ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (58) |
| 60 | legs_b | A (dumbbells only) | intermediate | Goblet Squat ×5, Single-Leg Glute Bridge ×4, Walking Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (62) | Goblet Squat ×4, Single-Leg Glute Bridge ×4, Walking Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3 (59) |
| 90 | full_b | C (reference kit) | beginner | Bulgarian Split Squat ×3, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Dumbbell Romanian Deadlift ×4, Lateral Raise ×3, Dead Bug ×3, Chest-Supported Dumbbell Row ×3, Incline Dumbbell Press ×3, Hammer Curl ×3, Overhead Tricep Extension ×3, Standing Dumbbell Calf Raise ×3 (88) | Bulgarian Split Squat ×3, Dumbbell Shoulder Press ×3, Band Lat Pulldown ×3, Lateral Raise ×4, Dead Bug ×3, Chest-Supported Dumbbell Row ×3, Incline Dumbbell Press ×3, Hammer Curl ×3, Overhead Tricep Extension ×3, Standing Dumbbell Calf Raise ×3 (81) |
| 90 | full_b | A (dumbbells only) | beginner | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Dumbbell Romanian Deadlift ×4, Lateral Raise ×3, Dead Bug ×3, Dumbbell Row ×3, Dumbbell Floor Press ×3, Hammer Curl ×3, Overhead Tricep Extension ×3, Standing Dumbbell Calf Raise ×3 (87) | Walking Lunge ×3, Dumbbell Shoulder Press ×3, Dumbbell Bent-Over Row ×3, Lateral Raise ×4, Dead Bug ×3, Dumbbell Row ×3, Dumbbell Floor Press ×3, Hammer Curl ×3, Overhead Tricep Extension ×3, Standing Dumbbell Calf Raise ×3 (81) |
| 90 | full_c | C (reference kit) | beginner | Goblet Squat ×4, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Slider Leg Curl ×3, Farmer Carry ×3, Dumbbell Romanian Deadlift ×3, Band Lat Pulldown ×3, Bicep Curl ×3, Band Triceps Extension ×3, Lateral Raise ×3 (82) | Goblet Squat ×4, Incline Dumbbell Press ×3, Chest-Supported Dumbbell Row ×3, Band Pull-Apart ×3, Dumbbell Romanian Deadlift ×3, Farmer Carry ×3, Band Lat Pulldown ×3, Bicep Curl ×3, Band Triceps Extension ×3, Lateral Raise ×3 (77) |
| 90 | full_c | A (dumbbells only) | beginner | Goblet Squat ×4, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Hamstring Walkout ×3, Farmer Carry ×3, Dumbbell Romanian Deadlift ×3, Bicep Curl ×3, Triceps Kickback ×3, Lateral Raise ×3 (78) | Goblet Squat ×4, Dumbbell Floor Press ×3, Dumbbell Bent-Over Row ×3, Rear Delt Fly ×3, Dumbbell Romanian Deadlift ×3, Farmer Carry ×3, Bicep Curl ×3, Triceps Kickback ×3, Lateral Raise ×3 (72) |
| 90 | lower_a | C (reference kit) | beginner | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Slider Leg Curl ×4, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3 (84) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3, Single-Leg Dumbbell Calf Raise ×3 (86) |
| 90 | lower_a | A (dumbbells only) | beginner | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Hamstring Walkout ×4, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3, Single-Leg Dumbbell Calf Raise ×3 (83) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Reverse Lunge ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3, Single-Leg Dumbbell Calf Raise ×3, Lying Leg Raise ×3 (81) |
| 90 | lower_b | C (reference kit) | beginner | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Bulgarian Split Squat ×3, Glute Bridge ×3, Slider Leg Curl ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Band Leg Extension ×3, Single-Leg Dumbbell Calf Raise ×2 (84) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Bulgarian Split Squat ×3, Glute Bridge ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Band Leg Extension ×3, Single-Leg Dumbbell Calf Raise ×2, Dead Bug ×3 (87) |
| 90 | lower_b | A (dumbbells only) | beginner | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Walking Lunge ×3, Glute Bridge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Single-Leg Dumbbell Calf Raise ×2, Dead Bug ×3 (81) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Walking Lunge ×3, Glute Bridge ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Single-Leg Dumbbell Calf Raise ×2, Dead Bug ×3 (75) |
| 90 | legs_a | C (reference kit) | beginner | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Bulgarian Split Squat ×3, Slider Leg Curl ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3, Single-Leg Dumbbell Calf Raise ×3 (90) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Bulgarian Split Squat ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3, Single-Leg Dumbbell Calf Raise ×3 (84) |
| 90 | legs_a | A (dumbbells only) | beginner | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Walking Lunge ×3, Hamstring Walkout ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3, Single-Leg Dumbbell Calf Raise ×3, Lying Leg Raise ×3 (84) | Goblet Squat ×5, Dumbbell Romanian Deadlift ×4, Walking Lunge ×3, Standing Dumbbell Calf Raise ×4, Dead Bug ×3, Glute Bridge ×3, Single-Leg Dumbbell Calf Raise ×3, Lying Leg Raise ×3 (77) |
| 90 | legs_b | C (reference kit) | beginner | Goblet Squat ×5, Glute Bridge ×4, Walking Lunge ×3, Slider Leg Curl ×4, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Dumbbell Squat ×3, Dead Bug ×3 (90) | Goblet Squat ×5, Glute Bridge ×4, Walking Lunge ×3, Dumbbell Romanian Deadlift ×3, Band Leg Extension ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Dumbbell Squat ×3, Dead Bug ×3 (89) |
| 90 | legs_b | A (dumbbells only) | beginner | Goblet Squat ×5, Glute Bridge ×4, Walking Lunge ×4, Hamstring Walkout ×4, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Dumbbell Squat ×3, Dead Bug ×3 (83) | Goblet Squat ×5, Glute Bridge ×5, Walking Lunge ×4, Dumbbell Romanian Deadlift ×3, Standing Dumbbell Calf Raise ×4, Lying Leg Raise ×3, Dumbbell Squat ×3, Dead Bug ×3 (84) |

**97 session variants change**, 60 of them at 30 or 45 minutes.
The corrected 30-minute plans retain hamstring work by redistributing sets; rest is not shortened.

## 3. Re-orderings evaluated (not adopted)

The length plan's trim order decides what a short session gives up. Where revision 4 removes a week's only
movement of a kind, a re-ordering that keeps it was run through the full matrix:

| Candidate | Pattern weeks recovered | Effect on muscle volume flags | Decision |
|---|---|---|---|
| Keep a lunge in the 6-day week at 30 min | 128 | Hamstrings +128, Quads -128 | Not adopted: it trades a muscle's weekly volume for a movement pattern the week's other exercises already cover |
| Keep an overhead press in the 4-day week at 30 min | 112 | Back +112, Shoulders -112, Biceps +112, Triceps -112 | Not adopted: it trades a muscle's weekly volume for a movement pattern the week's other exercises already cover |

Weekly **muscle** coverage was the priority (owner, 2026-12-06), so each re-ordering that cost more muscle
flags than the pattern weeks it recovered was left out. The remaining pattern gaps at 30 and 45 minutes are
accepted rather than forced:

- **Lunge** (6 days × 30): quads and glutes are trained by the squat and the hinge every leg day.
- **Overhead press** (4 days × 30, some kits): shoulders keep the lateral raise and pressing; back volume is kept instead.
- **Core** (2–3 days × 30, some kits): the essentials fill the 30 minutes; core returns at 45.
- **Hamstrings** (2–3 days × 30): proposed short-week floors reserve time for a hinge or curl.
  The change and its weekly volume trade-offs require owner review; calves may still be absent.
- **Carry** (3 days × 45): the Farmer Carry is the first trim of its session in both revisions; at 45 minutes it no longer fits.

## 4. Decision

Approved 2026-12-06 as the Muscle Gain home workouts, subject to the owner's final review of the trade-offs
above. The default is now revision 4, the Phase 4 review package and p5_4 are regenerated, and p5_4's
approval is requested with its new fingerprint once that review is done.
Strict duration becomes the standard for future Programs; the live gym Muscle Gain plans (2-minute
tolerance) get a separate review and are not changed.

