# Workout length — Muscle Gain pilot and review pack (4.3.9G)

**Status (2026-11-26):** priorities, flows and migration **approved and applied**. The usual length is
asked in onboarding and editable in Profile; Train shows the length chips and live preview for every
session with a stored plan. All 16 live Muscle Gain sessions have their plans stored, and Push B, Pull B and Legs B now have their
own content (approved and applied 2026-11-29).

## How the estimate works

`estimate = warm-up + Σ exercises (sets × work time + rest between sets + one changeover)`

| Piece | Value | Notes |
|---|---|---|
| Warm-up | 5 / 6 / 7 / 8 min at 30 / 45 / 60 / 90 | general warm-up plus ramp-up sets |
| Rep-based set | 45 s | |
| Timed set (plank, carry) | its top time | `reps_high` seconds |
| Rest | the stored `rest_sec` | between sets only; essentials keep full rest |
| Changeover | 75 s per exercise | setup, plates, walking to the next station |

A built session may run at most 2 minutes over its length, and aims to land within 8 minutes under it.

**Rules the code enforces:** essentials are never removed or taken below their minimum sets; only `sets`
changes on a kept exercise (rep range, rest, notes and `exercise_id` never change); added work only uses
exercises already in the Program (plus the approved optional easy walk); today's length applies to one session and the next workout uses the
saved default; if essentials alone don't fit, the session is flagged (`fits: false`), never silently cut.
Progression and history key on `exercise_id`, so changing length cannot touch them (tested).

## Per-session priorities and results

### Upper A (today: ~66 min)

- **Essential:** Bench Press, Barbell Row (min sets: Bench Press 3, Barbell Row 3)
- **Trim order:** cut Plank → cut Face Pull → Bicep Curl to 2 → Tricep Pushdown to 2 → Dumbbell Shoulder Press to 2 → Lat Pulldown to 2 → cut Bicep Curl → cut Tricep Pushdown → Bench Press to 3 → Barbell Row to 3 → cut Dumbbell Shoulder Press → cut Lat Pulldown
- **Add order:** Bench Press to 5 sets → Barbell Row to 5 sets → add Incline Dumbbell Press 3×8–12 → add Lateral Raise 3×12–20 → add Hammer Curl 2×10–15 → add Overhead Tricep Extension 2×10–15

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 31 min | Bench Press 3, Barbell Row 3, Dumbbell Shoulder Press 2, Lat Pulldown 2 | −Plank; −Face Pull; Bicep Curl 3→2 sets; Tricep Pushdown 3→2 sets; Dumbbell Shoulder Press 3→2 sets; Lat Pulldown 3→2 sets; −Bicep Curl; −Tricep Pushdown; Bench Press 4→3 sets; Barbell Row 4→3 sets |
| 45 | 46 min | Bench Press 4, Barbell Row 4, Dumbbell Shoulder Press 2, Lat Pulldown 2, Bicep Curl 2, Tricep Pushdown 2 | −Plank; −Face Pull; Bicep Curl 3→2 sets; Tricep Pushdown 3→2 sets; Dumbbell Shoulder Press 3→2 sets; Lat Pulldown 3→2 sets |
| 60 | 60 min | Bench Press 4, Barbell Row 4, Dumbbell Shoulder Press 3, Lat Pulldown 3, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3 | −Plank |
| 90 | 86 min | Bench Press 5, Barbell Row 5, Dumbbell Shoulder Press 3, Lat Pulldown 3, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3, Plank 3, Incline Dumbbell Press 3, Lateral Raise 3 | Bench Press 4→5 sets; Barbell Row 4→5 sets; +Incline Dumbbell Press 3 sets; +Lateral Raise 3 sets |

### Upper B (today: ~57 min)

- **Essential:** Incline Dumbbell Press, Seated Cable Row (min sets: Incline Dumbbell Press 3, Seated Cable Row 3)
- **Trim order:** cut Plank → Hammer Curl to 2 → Overhead Tricep Extension to 2 → Lateral Raise to 2 → cut Hammer Curl → cut Overhead Tricep Extension → Lat Pulldown to 2 → Incline Dumbbell Press to 3 → Seated Cable Row to 3 → cut Lateral Raise → cut Lat Pulldown
- **Add order:** Incline Dumbbell Press to 5 sets → Lat Pulldown to 4 sets → add Cable Fly 3×12–15 → add Face Pull 3×15–20 → add Straight-Arm Pulldown 2×12–15 → Lateral Raise to 4 sets

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 30 min | Incline Dumbbell Press 3, Seated Cable Row 4, Lat Pulldown 2, Lateral Raise 2 | −Plank; Hammer Curl 3→2 sets; Overhead Tricep Extension 3→2 sets; Lateral Raise 3→2 sets; −Hammer Curl; −Overhead Tricep Extension; Lat Pulldown 3→2 sets; Incline Dumbbell Press 4→3 sets |
| 45 | 46 min | Incline Dumbbell Press 4, Seated Cable Row 4, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 2, Overhead Tricep Extension 2 | −Plank; Hammer Curl 3→2 sets; Overhead Tricep Extension 3→2 sets |
| 60 | 57 min | Incline Dumbbell Press 4, Seated Cable Row 4, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3 | none |
| 90 | 80 min ⚠ short of target | Incline Dumbbell Press 5, Seated Cable Row 4, Lat Pulldown 4, Lateral Raise 4, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3, Cable Fly 3, Face Pull 3, Straight-Arm Pulldown 2 | Incline Dumbbell Press 4→5 sets; Lat Pulldown 3→4 sets; +Cable Fly 3 sets; +Face Pull 3 sets; +Straight-Arm Pulldown 2 sets; Lateral Raise 3→4 sets |

### Lower A (today: ~61 min)

- **Essential:** Barbell Back Squat, Romanian Deadlift (min sets: Barbell Back Squat 3, Romanian Deadlift 3)
- **Trim order:** Standing Calf Raise to 2 → Leg Extension to 2 → Leg Curl to 2 → cut Leg Extension → Reverse Lunge to 2 → Romanian Deadlift to 3 → cut Standing Calf Raise → Dead Bug to 2 → Barbell Back Squat to 3 → cut Reverse Lunge → cut Leg Curl → cut Dead Bug
- **Add order:** Barbell Back Squat to 5 sets → add Hip Thrust 3×10–15 → Leg Curl to 4 sets → add Seated Calf Raise 3×12–20 → add Hanging Knee Raise 3×10–15

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 30 min | Barbell Back Squat 3, Romanian Deadlift 3, Leg Curl 2, Dead Bug 2 | Standing Calf Raise 4→2 sets; Leg Extension 3→2 sets; Leg Curl 3→2 sets; −Leg Extension; Reverse Lunge 3→2 sets; Romanian Deadlift 4→3 sets; −Standing Calf Raise; Dead Bug 3→2 sets; Barbell Back Squat 4→3 sets; −Reverse Lunge |
| 45 | 47 min | Barbell Back Squat 4, Romanian Deadlift 4, Reverse Lunge 2, Leg Curl 2, Standing Calf Raise 2, Dead Bug 3 | Standing Calf Raise 4→2 sets; Leg Extension 3→2 sets; Leg Curl 3→2 sets; −Leg Extension; Reverse Lunge 3→2 sets |
| 60 | 61 min | Barbell Back Squat 4, Romanian Deadlift 4, Reverse Lunge 3, Leg Curl 3, Leg Extension 3, Standing Calf Raise 4, Dead Bug 3 | none |
| 90 | 85 min | Barbell Back Squat 5, Romanian Deadlift 4, Reverse Lunge 3, Leg Curl 4, Leg Extension 3, Standing Calf Raise 4, Dead Bug 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3 | Barbell Back Squat 4→5 sets; +Hip Thrust 3 sets; Leg Curl 3→4 sets; +Seated Calf Raise 3 sets; +Hanging Knee Raise 3 sets |

### Lower B (today: ~56 min)

- **Essential:** Leg Press, Romanian Deadlift (min sets: Leg Press 3, Romanian Deadlift 3)
- **Trim order:** cut Hanging Knee Raise → Seated Calf Raise to 2 → Leg Curl to 2 → Hip Thrust to 2 → cut Seated Calf Raise → Bulgarian Split Squat to 2 → Leg Press to 3 → cut Leg Curl → cut Hip Thrust → cut Bulgarian Split Squat
- **Add order:** Leg Press to 5 sets → Romanian Deadlift to 4 sets → add Leg Extension 3×12–15 → add Standing Calf Raise 2×12–20 → add Dead Bug 3×10–15

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 32 min | Leg Press 3, Romanian Deadlift 3, Bulgarian Split Squat 2, Hip Thrust 2, Leg Curl 2 | −Hanging Knee Raise; Seated Calf Raise 4→2 sets; Leg Curl 3→2 sets; Hip Thrust 3→2 sets; −Seated Calf Raise; Bulgarian Split Squat 3→2 sets; Leg Press 4→3 sets |
| 45 | 46 min | Leg Press 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 3, Seated Calf Raise 2 | −Hanging Knee Raise; Seated Calf Raise 4→2 sets |
| 60 | 56 min | Leg Press 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 3, Seated Calf Raise 4, Hanging Knee Raise 3 | none |
| 90 | 77 min ⚠ short of target | Leg Press 5, Romanian Deadlift 4, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 3, Seated Calf Raise 4, Hanging Knee Raise 3, Leg Extension 3, Standing Calf Raise 2, Dead Bug 3 | Leg Press 4→5 sets; Romanian Deadlift 3→4 sets; +Leg Extension 3 sets; +Standing Calf Raise 2 sets; +Dead Bug 3 sets |

### Push A (also the legacy Push) (today: ~54 min)

- **Essential:** Bench Press, Overhead Press (min sets: Bench Press 3, Overhead Press 2)
- **Trim order:** cut Plank → cut Overhead Tricep Extension → Cable Fly to 2 → Tricep Pushdown to 2 → Lateral Raise to 2 → cut Cable Fly → Bench Press to 3 → cut Tricep Pushdown → Overhead Press to 2 → cut Lateral Raise
- **Add order:** Bench Press to 5 sets → add Incline Dumbbell Press 3×8–12 → Lateral Raise to 4 sets → Overhead Tricep Extension to 3 sets → add Dumbbell Shoulder Press 2×8–12 → add Incline Treadmill Walk 1×600–900

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 30 min | Bench Press 3, Overhead Press 3, Lateral Raise 2, Tricep Pushdown 2 | −Plank; −Overhead Tricep Extension; Cable Fly 3→2 sets; Tricep Pushdown 3→2 sets; Lateral Raise 3→2 sets; −Cable Fly; Bench Press 4→3 sets |
| 45 | 47 min | Bench Press 4, Overhead Press 3, Lateral Raise 3, Cable Fly 3, Tricep Pushdown 3, Overhead Tricep Extension 2 | −Plank |
| 60 | 54 min | Bench Press 4, Overhead Press 3, Lateral Raise 3, Cable Fly 3, Tricep Pushdown 3, Overhead Tricep Extension 2, Plank 3 | none |
| 90 | 90 min | Bench Press 5, Overhead Press 3, Lateral Raise 4, Cable Fly 3, Tricep Pushdown 3, Overhead Tricep Extension 3, Plank 3, Incline Dumbbell Press 3, Dumbbell Shoulder Press 2, Incline Treadmill Walk 1 | Bench Press 4→5 sets; +Incline Dumbbell Press 3 sets; Lateral Raise 3→4 sets; Overhead Tricep Extension 2→3 sets; +Dumbbell Shoulder Press 2 sets; +Incline Treadmill Walk 1 sets |

### Pull A (also the legacy Pull) (today: ~53 min)

- **Essential:** Lat Pulldown, Barbell Row (min sets: Lat Pulldown 3, Barbell Row 3)
- **Trim order:** cut Hanging Knee Raise → cut Hammer Curl → Straight-Arm Pulldown to 2 → Face Pull to 2 → Barbell Curl to 2 → cut Straight-Arm Pulldown → Barbell Row to 3 → Lat Pulldown to 3 → cut Barbell Curl → cut Face Pull
- **Add order:** Barbell Row to 5 sets → add Seated Cable Row 3×8–12 → Hammer Curl to 3 sets → Face Pull to 4 sets → add Bicep Curl 2×12–15 → add Incline Treadmill Walk 1×600–900

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 30 min | Lat Pulldown 4, Barbell Row 3, Face Pull 2, Barbell Curl 2 | −Hanging Knee Raise; −Hammer Curl; Straight-Arm Pulldown 3→2 sets; Face Pull 3→2 sets; Barbell Curl 3→2 sets; −Straight-Arm Pulldown; Barbell Row 4→3 sets |
| 45 | 47 min | Lat Pulldown 4, Barbell Row 4, Face Pull 3, Straight-Arm Pulldown 3, Barbell Curl 3, Hammer Curl 2 | −Hanging Knee Raise |
| 60 | 53 min | Lat Pulldown 4, Barbell Row 4, Face Pull 3, Straight-Arm Pulldown 3, Barbell Curl 3, Hammer Curl 2, Hanging Knee Raise 3 | none |
| 90 | 87 min | Lat Pulldown 4, Barbell Row 5, Face Pull 4, Straight-Arm Pulldown 3, Barbell Curl 3, Hammer Curl 3, Hanging Knee Raise 3, Seated Cable Row 3, Bicep Curl 2, Incline Treadmill Walk 1 | Barbell Row 4→5 sets; +Seated Cable Row 3 sets; Hammer Curl 2→3 sets; Face Pull 3→4 sets; +Bicep Curl 2 sets; +Incline Treadmill Walk 1 sets |

### Legs A (also the legacy Legs) (today: ~58 min)

- **Essential:** Barbell Back Squat, Romanian Deadlift (min sets: Barbell Back Squat 3, Romanian Deadlift 2)
- **Trim order:** Standing Calf Raise to 2 → Leg Extension to 2 → Leg Curl to 2 → cut Leg Extension → Bulgarian Split Squat to 2 → Barbell Back Squat to 3 → cut Standing Calf Raise → Dead Bug to 2 → Romanian Deadlift to 2 → cut Bulgarian Split Squat → cut Leg Curl → cut Dead Bug
- **Add order:** Barbell Back Squat to 5 sets → add Hip Thrust 3×10–15 → Romanian Deadlift to 4 sets → add Seated Calf Raise 3×12–20 → add Hanging Knee Raise 3×10–15

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 31 min | Barbell Back Squat 3, Romanian Deadlift 2, Bulgarian Split Squat 2, Leg Curl 2, Dead Bug 2 | Standing Calf Raise 4→2 sets; Leg Extension 3→2 sets; Leg Curl 3→2 sets; −Leg Extension; Bulgarian Split Squat 3→2 sets; Barbell Back Squat 4→3 sets; −Standing Calf Raise; Dead Bug 3→2 sets; Romanian Deadlift 3→2 sets |
| 45 | 46 min | Barbell Back Squat 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Leg Curl 2, Standing Calf Raise 2, Dead Bug 3 | Standing Calf Raise 4→2 sets; Leg Extension 3→2 sets; Leg Curl 3→2 sets; −Leg Extension |
| 60 | 58 min | Barbell Back Squat 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Leg Curl 3, Leg Extension 3, Standing Calf Raise 4, Dead Bug 3 | none |
| 90 | 83 min | Barbell Back Squat 5, Romanian Deadlift 4, Bulgarian Split Squat 3, Leg Curl 3, Leg Extension 3, Standing Calf Raise 4, Dead Bug 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3 | Barbell Back Squat 4→5 sets; +Hip Thrust 3 sets; Romanian Deadlift 3→4 sets; +Seated Calf Raise 3 sets; +Hanging Knee Raise 3 sets |

### Push B (today: ~51 min)

- **Essential:** Incline Bench Press, Machine Shoulder Press (min sets: Incline Bench Press 3, Machine Shoulder Press 2)
- **Trim order:** cut Cable Crunch → cut Overhead Cable Triceps Extension → Pec Deck to 2 → Rope Pushdown to 2 → Cable Lateral Raise to 2 → cut Pec Deck → Incline Bench Press to 3 → cut Rope Pushdown → Machine Shoulder Press to 2 → cut Cable Lateral Raise
- **Add order:** Incline Bench Press to 5 sets → add Close-Grip Bench Press 3×8–12 → Cable Lateral Raise to 4 sets → Overhead Cable Triceps Extension to 3 sets → Pec Deck to 4 sets → add Incline Treadmill Walk 1×600–900

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 31 min | Incline Bench Press 4, Machine Shoulder Press 3, Cable Lateral Raise 2, Rope Pushdown 2 | −Cable Crunch; −Overhead Cable Triceps Extension; Pec Deck 3→2 sets; Rope Pushdown 3→2 sets; Cable Lateral Raise 3→2 sets; −Pec Deck |
| 45 | 45 min | Incline Bench Press 4, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 3, Rope Pushdown 3, Overhead Cable Triceps Extension 2 | −Cable Crunch |
| 60 | 54 min | Incline Bench Press 5, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 3, Rope Pushdown 3, Overhead Cable Triceps Extension 2, Cable Crunch 3 | Incline Bench Press 4→5 sets |
| 90 | 83 min | Incline Bench Press 5, Machine Shoulder Press 3, Pec Deck 4, Cable Lateral Raise 4, Rope Pushdown 3, Overhead Cable Triceps Extension 3, Cable Crunch 3, Close-Grip Bench Press 3, Incline Treadmill Walk 1 | Incline Bench Press 4→5 sets; +Close-Grip Bench Press 3 sets; Cable Lateral Raise 3→4 sets; Overhead Cable Triceps Extension 2→3 sets; Pec Deck 3→4 sets; +Incline Treadmill Walk 1 sets |

### Pull B (today: ~53 min)

- **Essential:** Neutral-Grip Lat Pulldown, Chest-Supported Row (min sets: Neutral-Grip Lat Pulldown 3, Chest-Supported Row 3)
- **Trim order:** cut Hanging Leg Raise → cut Cable Curl → Single-Arm Cable Row to 2 → Reverse Pec Deck to 2 → Incline Dumbbell Curl to 2 → cut Single-Arm Cable Row → Chest-Supported Row to 3 → Neutral-Grip Lat Pulldown to 3 → cut Incline Dumbbell Curl → cut Reverse Pec Deck
- **Add order:** Chest-Supported Row to 5 sets → add Dumbbell Row 3×8–12 → Cable Curl to 3 sets → Reverse Pec Deck to 4 sets → add Incline Treadmill Walk 1×600–900

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 30 min | Neutral-Grip Lat Pulldown 4, Chest-Supported Row 3, Reverse Pec Deck 2, Incline Dumbbell Curl 2 | −Hanging Leg Raise; −Cable Curl; Single-Arm Cable Row 3→2 sets; Reverse Pec Deck 3→2 sets; Incline Dumbbell Curl 3→2 sets; −Single-Arm Cable Row; Chest-Supported Row 4→3 sets |
| 45 | 47 min | Neutral-Grip Lat Pulldown 4, Chest-Supported Row 4, Single-Arm Cable Row 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Cable Curl 2 | −Hanging Leg Raise |
| 60 | 53 min | Neutral-Grip Lat Pulldown 4, Chest-Supported Row 4, Single-Arm Cable Row 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Cable Curl 2, Hanging Leg Raise 3 | none |
| 90 | 83 min | Neutral-Grip Lat Pulldown 4, Chest-Supported Row 5, Single-Arm Cable Row 3, Reverse Pec Deck 4, Incline Dumbbell Curl 3, Cable Curl 3, Hanging Leg Raise 3, Dumbbell Row 3, Incline Treadmill Walk 1 | Chest-Supported Row 4→5 sets; +Dumbbell Row 3 sets; Cable Curl 2→3 sets; Reverse Pec Deck 3→4 sets; +Incline Treadmill Walk 1 sets |

### Legs B (today: ~59 min)

- **Essential:** Hack Squat, Hip Thrust (min sets: Hack Squat 3, Hip Thrust 3)
- **Trim order:** cut Hanging Knee Raise → Seated Calf Raise to 2 → Leg Extension to 2 → Seated Leg Curl to 2 → cut Leg Extension → Walking Lunge to 2 → Hack Squat to 3 → cut Seated Calf Raise → Hip Thrust to 3 → cut Walking Lunge → cut Seated Leg Curl
- **Add order:** Hack Squat to 5 sets → add Leg Press 3×10–15 → Seated Leg Curl to 4 sets → add Dead Bug 3×10–15 → Walking Lunge to 4 sets → Hip Thrust to 5 sets

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 32 min | Hack Squat 3, Hip Thrust 4, Walking Lunge 2, Seated Leg Curl 2 | −Hanging Knee Raise; Seated Calf Raise 4→2 sets; Leg Extension 3→2 sets; Seated Leg Curl 3→2 sets; −Leg Extension; Walking Lunge 3→2 sets; Hack Squat 4→3 sets; −Seated Calf Raise |
| 45 | 46 min | Hack Squat 4, Hip Thrust 4, Walking Lunge 3, Seated Leg Curl 2, Leg Extension 2, Seated Calf Raise 2 | −Hanging Knee Raise; Seated Calf Raise 4→2 sets; Leg Extension 3→2 sets; Seated Leg Curl 3→2 sets |
| 60 | 59 min | Hack Squat 4, Hip Thrust 4, Walking Lunge 3, Seated Leg Curl 3, Leg Extension 3, Seated Calf Raise 4, Hanging Knee Raise 3 | none |
| 90 | 83 min | Hack Squat 5, Hip Thrust 5, Walking Lunge 4, Seated Leg Curl 4, Leg Extension 3, Seated Calf Raise 4, Hanging Knee Raise 3, Leg Press 3, Dead Bug 3 | Hack Squat 4→5 sets; +Leg Press 3 sets; Seated Leg Curl 3→4 sets; +Dead Bug 3 sets; Walking Lunge 3→4 sets; Hip Thrust 4→5 sets |

### Full Body A (today: ~66 min)

- **Essential:** Barbell Back Squat, Bench Press, Barbell Row (min sets: Barbell Back Squat 3, Bench Press 3, Barbell Row 3)
- **Trim order:** cut Plank → Bicep Curl to 2 → Tricep Pushdown to 2 → Romanian Deadlift to 2 → cut Bicep Curl → cut Tricep Pushdown → Barbell Back Squat to 3 → Bench Press to 3 → Barbell Row to 3 → cut Romanian Deadlift
- **Add order:** add Lat Pulldown 3×8–12 → add Lateral Raise 3×12–20 → Romanian Deadlift to 4 sets → add Standing Calf Raise 3×12–20 → Bicep Curl to 4 sets

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 31 min | Barbell Back Squat 3, Bench Press 3, Barbell Row 3 | −Plank; Bicep Curl 3→2 sets; Tricep Pushdown 3→2 sets; Romanian Deadlift 3→2 sets; −Bicep Curl; −Tricep Pushdown; Barbell Back Squat 4→3 sets; Bench Press 4→3 sets; Barbell Row 4→3 sets; −Romanian Deadlift |
| 45 | 46 min | Barbell Back Squat 4, Bench Press 4, Barbell Row 4, Romanian Deadlift 2 | −Plank; Bicep Curl 3→2 sets; Tricep Pushdown 3→2 sets; Romanian Deadlift 3→2 sets; −Bicep Curl; −Tricep Pushdown |
| 60 | 60 min | Barbell Back Squat 4, Bench Press 4, Barbell Row 4, Romanian Deadlift 3, Bicep Curl 3, Tricep Pushdown 3 | −Plank |
| 90 | 87 min | Barbell Back Squat 4, Bench Press 4, Barbell Row 4, Romanian Deadlift 4, Bicep Curl 3, Tricep Pushdown 3, Plank 3, Lat Pulldown 3, Lateral Raise 3, Standing Calf Raise 3 | +Lat Pulldown 3 sets; +Lateral Raise 3 sets; Romanian Deadlift 3→4 sets; +Standing Calf Raise 3 sets |

### Full Body B (today: ~46 min)

- **Essential:** Bulgarian Split Squat, Overhead Press, Lat Pulldown (min sets: Bulgarian Split Squat 2, Overhead Press 3, Lat Pulldown 3)
- **Trim order:** Lateral Raise to 2 → Romanian Deadlift to 2 → cut Lateral Raise → Dead Bug to 2 → Bulgarian Split Squat to 2 → cut Romanian Deadlift → cut Dead Bug
- **Add order:** add Barbell Row 3×6–10 → add Incline Dumbbell Press 3×8–12 → add Hammer Curl 3×10–15 → add Overhead Tricep Extension 3×10–15 → Romanian Deadlift to 4 sets → add Standing Calf Raise 3×12–20 → Lateral Raise to 4 sets

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 32 min | Bulgarian Split Squat 2, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 2, Dead Bug 2 | Lateral Raise 3→2 sets; Romanian Deadlift 3→2 sets; −Lateral Raise; Dead Bug 3→2 sets; Bulgarian Split Squat 3→2 sets |
| 45 | 45 min | Bulgarian Split Squat 3, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 3, Lateral Raise 3, Dead Bug 3 | none |
| 60 | 54 min | Bulgarian Split Squat 3, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 3, Lateral Raise 3, Dead Bug 3, Barbell Row 3 | +Barbell Row 3 sets |
| 90 | 82 min ⚠ short of target | Bulgarian Split Squat 3, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 4, Lateral Raise 4, Dead Bug 3, Barbell Row 3, Incline Dumbbell Press 3, Hammer Curl 3, Overhead Tricep Extension 3, Standing Calf Raise 3 | +Barbell Row 3 sets; +Incline Dumbbell Press 3 sets; +Hammer Curl 3 sets; +Overhead Tricep Extension 3 sets; Romanian Deadlift 3→4 sets; +Standing Calf Raise 3 sets; Lateral Raise 3→4 sets |

### Full Body C (today: ~44 min)

- **Essential:** Leg Press, Incline Dumbbell Press, Seated Cable Row (min sets: Leg Press 3, Incline Dumbbell Press 3, Seated Cable Row 3)
- **Trim order:** cut Farmer Carry → Face Pull to 2 → Leg Curl to 2 → cut Face Pull → cut Leg Curl
- **Add order:** add Romanian Deadlift 3×8–12 → add Lat Pulldown 3×8–12 → add Bicep Curl 3×10–15 → add Tricep Pushdown 3×10–15 → add Lateral Raise 3×12–20 → Leg Press to 4 sets

| Length | Estimate | Exercises | What changed |
|---|---|---|---|
| 30 | 29 min | Leg Press 3, Incline Dumbbell Press 3, Seated Cable Row 3, Leg Curl 2 | −Farmer Carry; Face Pull 3→2 sets; Leg Curl 3→2 sets; −Face Pull |
| 45 | 43 min | Leg Press 3, Incline Dumbbell Press 3, Seated Cable Row 3, Face Pull 3, Leg Curl 3, Farmer Carry 3 | none |
| 60 | 57 min | Leg Press 3, Incline Dumbbell Press 3, Seated Cable Row 3, Face Pull 3, Leg Curl 3, Farmer Carry 3, Romanian Deadlift 3, Lat Pulldown 3 | +Romanian Deadlift 3 sets; +Lat Pulldown 3 sets |
| 90 | 77 min ⚠ short of target | Leg Press 4, Incline Dumbbell Press 3, Seated Cable Row 3, Face Pull 3, Leg Curl 3, Farmer Carry 3, Romanian Deadlift 3, Lat Pulldown 3, Bicep Curl 3, Tricep Pushdown 3, Lateral Raise 3 | +Romanian Deadlift 3 sets; +Lat Pulldown 3 sets; +Bicep Curl 3 sets; +Tricep Pushdown 3 sets; +Lateral Raise 3 sets; Leg Press 3→4 sets |

## Weekly check, every supported day count

Estimates per session in schedule order (minutes). Every session at every day count fits 30, 45 and 60,
and every 45-minute week keeps at least one core exercise.

| Days | Sessions | 30 | 45 | 60 | 90 |
|---|---|---|---|---|---|
| 2 | full_a, full_b | 31 / 32 | 46 / 45 | 60 / 54 | 87 / 82 |
| 3 | full_a, full_b, full_c | 31 / 32 / 29 | 46 / 45 / 43 | 60 / 54 / 57 | 87 / 82 / 77 |
| 4 | upper_a, lower_a, upper_b, lower_b | 31 / 30 / 30 / 32 | 46 / 47 / 46 / 46 | 60 / 61 / 57 / 56 | 86 / 85 / 80 / 77 |
| 5 | push_a, pull_a, legs_a, upper_b, lower_b | 30 / 30 / 31 / 30 / 32 | 47 / 47 / 46 / 46 / 46 | 54 / 53 / 58 / 57 / 56 | 90 / 87 / 83 / 80 / 77 |
| 6 | push_a, pull_a, legs_a, push_b, pull_b, legs_b | 30 / 30 / 31 / 31 / 30 / 32 | 47 / 47 / 46 / 45 / 47 / 46 | 54 / 53 / 58 / 54 / 53 / 59 | 90 / 87 / 83 / 83 / 83 / 83 |

At 90 minutes, Push and Pull now reach about 87–90 with the optional walk. Upper B, Lower B and Full
Body C land at about 77–80 using lifting only, which is the accepted result for the 90 option.

## Decisions (owner-approved 2026-11-26)

1. **90-minute Push and Pull** end with an optional easy Incline Treadmill Walk, 10–15 min at a pace you
   can talk at. It shortens itself to fit and never appears below 90 minutes.
2. **Short-session coverage:** at 30 minutes core, calves and arm isolation may drop for the week. At 45,
   Dead Bug is cut last on Full Body B, Lower A and Legs A, so every 45-minute week keeps one core exercise.
3. **Distinct Push, Pull and Legs B** — content below, approved and applied 2026-11-29 (migration `20261129053249`).
4. **Per-session priorities** as listed above — stored for 13 live sessions (migration `20261126182616`).
5. **Flows and migration** — built as below; columns added by migration `20261126182055`.

## Push B, Pull B and Legs B — content (live since 2026-11-29)

Today these are exact copies of Push A, Pull A and Legs A, so a 6-day user repeats the same three
workouts. Each B version below shares at most two exercises with its A version and uses only catalog
exercises. Rep ranges were chosen for muscle gain progression, as you asked.

| Push B | Pull B | Legs B |
|---|---|---|
| Incline Bench Press 4 × 6–10 | Neutral-Grip Lat Pulldown 4 × 8–12 | Hack Squat 4 × 8–12 |
| Machine Shoulder Press 3 × 8–12 | Chest-Supported Row 4 × 8–12 | Hip Thrust 4 × 8–12 |
| Pec Deck 3 × 10–15 | Single-Arm Cable Row 3 × 10–12 | Walking Lunge 3 × 10–12 per leg |
| Cable Lateral Raise 3 × 12–20 | Reverse Pec Deck 3 × 12–20 | Seated Leg Curl 3 × 10–15 |
| Rope Pushdown 3 × 10–15 | Incline Dumbbell Curl 3 × 10–12 | Leg Extension 3 × 12–15 |
| Overhead Cable Triceps Extension 2 × 10–15 | Cable Curl 2 × 12–15 | Seated Calf Raise 4 × 12–20 |
| Cable Crunch 3 × 10–15 | Hanging Leg Raise 3 × 8–12 | Hanging Knee Raise 3 × 10–15 |

Applied by one guarded migration that replaced the three Routines' exercises and stored their length
plans. Existing history stays as logged; members' next B workout uses the new content.

## Flows (built)

**Onboarding.** New question after "Training Days Per Week": *"How long do you usually want to train?"*
(30, 45, 60, 90; 60 preselected because today's sessions are built around it). It joins the onboarding
draft and is saved with the other answers.

**Existing users.** No saved length means 60 minutes, so nothing changes for them. Train's next-up card
shows a link, *"Set your usual workout length"*, until they choose one.

**Profile.** New row *"Usual Workout Length"* under the goal rows, opening a sheet that writes only
`workout_minutes` (`profile.html?edit=length` also opens it).

**Train.** The next-up card shows four chips with the usual length selected. Changing one updates the
preview right away: estimated minutes, what was shortened or added, and the exercise list with sets.
Start carries the chosen length for that one workout; the next workout starts on the usual length
again. A workout started at a chosen length resumes with the same version. Sessions without a stored
plan show no chips and start exactly as before.

## Schedule review — status

- **Advanced Muscle and Advanced Home Strength:** already handled by PR #143 (owner-approved
  2026-11-25; its database rows are applied, the schedule mapping waits for that PR to merge). Their
  length plans come after it merges.
- **Home Fat Loss:** not built yet; its sessions and weekly shape get written with the Program.
- **Bodyweight Fat Loss:** repeats the same four sessions at 4–6 days; review before its rollout.

## 90-Day Fat Loss Blueprint — approved and applied (2026-11-29, migration `20261129061351`)

**Rules.** The optional walk always finishes the workout: its time is reserved first, but it is listed after every lifting exercise. Each length is a target, and a Blueprint session never runs longer than the length chosen; the estimate counts warm-up (5/6/7/8 min at 30/45/60/90), 45 s per working set, the prescribed rest and a 75 s changeover per exercise. At 30 and 45 the main lifts stay and there is no walk. At 60 and 90 the optional easy Incline Treadmill Walk is added first (8–25 min, it shortens to fit), then lifting sets and accessories until the session is full (the walk never exceeds 25 min). Saved default 60 and "60 for today" build the identical session (tested). The walk is shown apart from the lifting before Start, and skipping it and pressing Finish ends the workout normally.

**Current users:** none. No account has Blueprint as its active Program, no enrolment exists, and no Blueprint workout has ever been logged (checked 2026-11-29). Nobody’s current workout or progression changes.

### Per workout: what stays at 30, returns at 45, is added at 60 and 90

#### Upper A — stored as written: Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Tricep Pushdown 3, Bicep Curl 3, Plank 3 (~50 min)

Main lifts (never cut, full rest): Dumbbell Press, Seated Cable Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 27 | 27 | — | vs stored: Dumbbell Shoulder Press 3→2, Lat Pulldown 3→2, −Tricep Pushdown, −Bicep Curl, −Plank | Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 2, Lat Pulldown 2 |
| 45 | 43 | 43 | — | Dumbbell Shoulder Press 2→3, Lat Pulldown 2→3, +Tricep Pushdown 3, +Bicep Curl 3 | Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Tricep Pushdown 3, Bicep Curl 3 |
| 60 | 60 | 52 | 8 | +walk 8 min, +Plank 3 | Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Tricep Pushdown 3, Bicep Curl 3, Plank 3 [core], Incline Treadmill Walk 8 min (optional) |
| 90 | 90 | 65 | 25 | +walk 25 min, Dumbbell Press 3→4, Seated Cable Row 3→4, Dumbbell Shoulder Press 3→4, +Lateral Raise 3 | Dumbbell Press 4, Seated Cable Row 4, Dumbbell Shoulder Press 4, Lat Pulldown 3, Tricep Pushdown 3, Bicep Curl 3, Plank 3 [core], Lateral Raise 3, Incline Treadmill Walk 25 min (optional) |

#### Lower A — stored as written: Goblet Squat 3, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3 (~43 min)

Main lifts (never cut, full rest): Goblet Squat, Romanian Deadlift.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs stored: Split Squat 3→2, Leg Curl 3→2, −Standing Calf Raise, Dead Bug 3→2 | Goblet Squat 3, Romanian Deadlift 3, Split Squat 2, Leg Curl 2, Dead Bug 2 [core] |
| 45 | 44 | 44 | — | Goblet Squat 3→4, Split Squat 2→3, Leg Curl 2→3, +Standing Calf Raise 3, Dead Bug 2→3 | Goblet Squat 4, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3 [core] |
| 60 | 59 | 44 | 15 | +walk 15 min, Goblet Squat 4→3 | Goblet Squat 3, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3 [core], Incline Treadmill Walk 15 min (optional) |
| 90 | 90 | 65 | 25 | +walk 25 min, Goblet Squat 3→4, Romanian Deadlift 3→4, Split Squat 3→4, Leg Curl 3→4, +Hip Thrust 3, +Farmer Carry 3 | Goblet Squat 4, Romanian Deadlift 4, Split Squat 4, Leg Curl 4, Standing Calf Raise 3, Dead Bug 3 [core], Hip Thrust 3, Farmer Carry 3, Incline Treadmill Walk 25 min (optional) |

#### Upper B — stored as written: Incline Dumbbell Press 3, Seated Cable Row 3, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3 (~49 min)

Main lifts (never cut, full rest): Incline Dumbbell Press, Seated Cable Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 28 | 28 | — | vs stored: Lateral Raise 3→2, −Hammer Curl, −Overhead Tricep Extension, −Plank | Incline Dumbbell Press 3, Seated Cable Row 3, Lat Pulldown 3, Lateral Raise 2 |
| 45 | 42 | 42 | — | Lateral Raise 2→3, +Hammer Curl 3, +Overhead Tricep Extension 3 | Incline Dumbbell Press 3, Seated Cable Row 3, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3 |
| 60 | 60 | 51 | 9 | +walk 9 min, +Plank 3 | Incline Dumbbell Press 3, Seated Cable Row 3, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3 [core], Incline Treadmill Walk 9 min (optional) |
| 90 | 89 | 64 | 25 | +walk 25 min, Incline Dumbbell Press 3→4, Seated Cable Row 3→4, Lat Pulldown 3→4, +Face Pull 3 | Incline Dumbbell Press 4, Seated Cable Row 4, Lat Pulldown 4, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3 [core], Face Pull 3, Incline Treadmill Walk 25 min (optional) |

#### Lower B — stored as written: Leg Press 3, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3 (~43 min)

Main lifts (never cut, full rest): Leg Press, Romanian Deadlift.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 28 | 28 | — | vs stored: Hip Thrust 3→2, −Seated Calf Raise, −Hanging Knee Raise | Leg Press 3, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 2 |
| 45 | 44 | 44 | — | Leg Press 3→4, Hip Thrust 2→3, +Seated Calf Raise 3, +Hanging Knee Raise 3 | Leg Press 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3 [core] |
| 60 | 59 | 44 | 15 | +walk 15 min, Leg Press 4→3 | Leg Press 3, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3 [core], Incline Treadmill Walk 15 min (optional) |
| 90 | 90 | 65 | 25 | +walk 25 min, Leg Press 3→4, Romanian Deadlift 3→4, Bulgarian Split Squat 3→4, Hip Thrust 3→4, +Leg Curl 3, +Dead Bug 3 | Leg Press 4, Romanian Deadlift 4, Bulgarian Split Squat 4, Hip Thrust 4, Seated Calf Raise 3, Hanging Knee Raise 3 [core], Leg Curl 3, Dead Bug 3 [core], Incline Treadmill Walk 25 min (optional) |

#### Push A — stored as written: Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Overhead Tricep Extension 3, Plank 3 (~49 min)

Main lifts (never cut, full rest): Dumbbell Press, Dumbbell Shoulder Press.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs stored: Incline Dumbbell Press 3→2, Lateral Raise 3→2, Tricep Pushdown 3→2, −Overhead Tricep Extension, −Plank | Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 2, Lateral Raise 2, Tricep Pushdown 2 |
| 45 | 42 | 42 | — | Incline Dumbbell Press 2→3, Lateral Raise 2→3, Tricep Pushdown 2→3, +Overhead Tricep Extension 3 | Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Overhead Tricep Extension 3 |
| 60 | 60 | 51 | 9 | +walk 9 min, +Plank 3 | Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Overhead Tricep Extension 3, Plank 3 [core], Incline Treadmill Walk 9 min (optional) |
| 90 | 88 | 63 | 25 | +walk 25 min, Dumbbell Press 3→4, Dumbbell Shoulder Press 3→4, Lateral Raise 3→4, +Face Pull 3 | Dumbbell Press 4, Dumbbell Shoulder Press 4, Incline Dumbbell Press 3, Lateral Raise 4, Tricep Pushdown 3, Overhead Tricep Extension 3, Plank 3 [core], Face Pull 3, Incline Treadmill Walk 25 min (optional) |

#### Pull A — stored as written: Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 3, Hanging Knee Raise 3 (~49 min)

Main lifts (never cut, full rest): Lat Pulldown, Seated Cable Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs stored: Dumbbell Row 3→2, Face Pull 3→2, Bicep Curl 3→2, −Hammer Curl, −Hanging Knee Raise | Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 2, Face Pull 2, Bicep Curl 2 |
| 45 | 42 | 42 | — | Dumbbell Row 2→3, Face Pull 2→3, Bicep Curl 2→3, +Hammer Curl 3 | Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 3 |
| 60 | 60 | 50 | 10 | +walk 10 min, +Hanging Knee Raise 3 | Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 3, Hanging Knee Raise 3 [core], Incline Treadmill Walk 10 min (optional) |
| 90 | 90 | 65 | 25 | +walk 25 min, Lat Pulldown 3→4, Seated Cable Row 3→4, Dumbbell Row 3→4, Face Pull 3→4, +Farmer Carry 3 | Lat Pulldown 4, Seated Cable Row 4, Dumbbell Row 4, Face Pull 4, Bicep Curl 3, Hammer Curl 3, Hanging Knee Raise 3 [core], Farmer Carry 3, Incline Treadmill Walk 25 min (optional) |

#### Legs A — stored as written: Goblet Squat 3, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3 (~43 min)

Main lifts (never cut, full rest): Goblet Squat, Romanian Deadlift.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs stored: Split Squat 3→2, Leg Curl 3→2, −Standing Calf Raise, Dead Bug 3→2 | Goblet Squat 3, Romanian Deadlift 3, Split Squat 2, Leg Curl 2, Dead Bug 2 [core] |
| 45 | 44 | 44 | — | Goblet Squat 3→4, Split Squat 2→3, Leg Curl 2→3, +Standing Calf Raise 3, Dead Bug 2→3 | Goblet Squat 4, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3 [core] |
| 60 | 59 | 44 | 15 | +walk 15 min, Goblet Squat 4→3 | Goblet Squat 3, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3 [core], Incline Treadmill Walk 15 min (optional) |
| 90 | 90 | 65 | 25 | +walk 25 min, Goblet Squat 3→4, Romanian Deadlift 3→4, Split Squat 3→4, Leg Curl 3→4, +Hip Thrust 3, +Farmer Carry 3 | Goblet Squat 4, Romanian Deadlift 4, Split Squat 4, Leg Curl 4, Standing Calf Raise 3, Dead Bug 3 [core], Hip Thrust 3, Farmer Carry 3, Incline Treadmill Walk 25 min (optional) |

#### Push B (proposed) — stored as written: Incline Dumbbell Press 3, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 3, Rope Pushdown 3, Cable Crunch 3 (~42 min)

Main lifts (never cut, full rest): Incline Dumbbell Press, Machine Shoulder Press.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 29 | 29 | — | vs stored: Pec Deck 3→2, Cable Lateral Raise 3→2, Rope Pushdown 3→2, −Cable Crunch | Incline Dumbbell Press 3, Machine Shoulder Press 3, Pec Deck 2, Cable Lateral Raise 2, Rope Pushdown 2 |
| 45 | 45 | 45 | — | Incline Dumbbell Press 3→4, Pec Deck 2→3, Cable Lateral Raise 2→4, Rope Pushdown 2→3, +Cable Crunch 3 | Incline Dumbbell Press 4, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 4, Rope Pushdown 3, Cable Crunch 3 [core] |
| 60 | 59 | 43 | 16 | +walk 16 min, Incline Dumbbell Press 4→3, Cable Lateral Raise 4→3 | Incline Dumbbell Press 3, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 3, Rope Pushdown 3, Cable Crunch 3 [core], Incline Treadmill Walk 16 min (optional) |
| 90 | 90 | 65 | 25 | +walk 25 min, Incline Dumbbell Press 3→4, Machine Shoulder Press 3→4, Pec Deck 3→4, Cable Lateral Raise 3→4, Rope Pushdown 3→4, +Overhead Tricep Extension 3, +Face Pull 3 | Incline Dumbbell Press 4, Machine Shoulder Press 4, Pec Deck 4, Cable Lateral Raise 4, Rope Pushdown 4, Cable Crunch 3 [core], Overhead Tricep Extension 3, Face Pull 3, Incline Treadmill Walk 25 min (optional) |

#### Pull B (proposed) — stored as written: Neutral-Grip Lat Pulldown 3, Chest-Supported Row 3, Single-Arm Cable Row 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Dead Bug 3 (~42 min)

Main lifts (never cut, full rest): Neutral-Grip Lat Pulldown, Chest-Supported Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 29 | 29 | — | vs stored: Single-Arm Cable Row 3→2, Reverse Pec Deck 3→2, −Incline Dumbbell Curl, Dead Bug 3→2 | Neutral-Grip Lat Pulldown 3, Chest-Supported Row 3, Single-Arm Cable Row 2, Reverse Pec Deck 2, Dead Bug 2 [core] |
| 45 | 45 | 45 | — | Neutral-Grip Lat Pulldown 3→4, Single-Arm Cable Row 2→4, Reverse Pec Deck 2→3, +Incline Dumbbell Curl 3, Dead Bug 2→3 | Neutral-Grip Lat Pulldown 4, Chest-Supported Row 3, Single-Arm Cable Row 4, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Dead Bug 3 [core] |
| 60 | 59 | 43 | 16 | +walk 16 min, Neutral-Grip Lat Pulldown 4→3, Single-Arm Cable Row 4→3 | Neutral-Grip Lat Pulldown 3, Chest-Supported Row 3, Single-Arm Cable Row 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Dead Bug 3 [core], Incline Treadmill Walk 16 min (optional) |
| 90 | 88 | 63 | 25 | +walk 25 min, Neutral-Grip Lat Pulldown 3→4, Chest-Supported Row 3→4, Single-Arm Cable Row 3→4, Reverse Pec Deck 3→4, +Hammer Curl 3, +Face Pull 3 | Neutral-Grip Lat Pulldown 4, Chest-Supported Row 4, Single-Arm Cable Row 4, Reverse Pec Deck 4, Incline Dumbbell Curl 3, Dead Bug 3 [core], Hammer Curl 3, Face Pull 3, Incline Treadmill Walk 25 min (optional) |

#### Legs B (proposed) — stored as written: Leg Press 3, Hip Thrust 3, Walking Lunge 3, Seated Leg Curl 3, Seated Calf Raise 3, Plank 3 (~44 min)

Main lifts (never cut, full rest): Leg Press, Hip Thrust.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 28 | 28 | — | vs stored: Seated Leg Curl 3→2, −Seated Calf Raise, −Plank | Leg Press 3, Hip Thrust 3, Walking Lunge 3, Seated Leg Curl 2 |
| 45 | 45 | 45 | — | Leg Press 3→4, Seated Leg Curl 2→3, +Seated Calf Raise 3, +Plank 3 | Leg Press 4, Hip Thrust 3, Walking Lunge 3, Seated Leg Curl 3, Seated Calf Raise 3, Plank 3 [core] |
| 60 | 60 | 45 | 15 | +walk 15 min, Leg Press 4→3 | Leg Press 3, Hip Thrust 3, Walking Lunge 3, Seated Leg Curl 3, Seated Calf Raise 3, Plank 3 [core], Incline Treadmill Walk 15 min (optional) |
| 90 | 89 | 64 | 25 | +walk 25 min, Leg Press 3→4, Hip Thrust 3→4, Walking Lunge 3→4, +Leg Extension 3, +Farmer Carry 3 | Leg Press 4, Hip Thrust 4, Walking Lunge 4, Seated Leg Curl 3, Seated Calf Raise 3, Plank 3 [core], Leg Extension 3, Farmer Carry 3, Incline Treadmill Walk 25 min (optional) |

#### Full Body A — stored as written: Goblet Squat 3, Dumbbell Press 3, Seated Cable Row 3, Romanian Deadlift 3, Bicep Curl 2, Plank 3 (~43 min)

Main lifts (never cut, full rest): Goblet Squat, Dumbbell Press, Seated Cable Row, Romanian Deadlift.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 27 | 27 | — | vs stored: Goblet Squat 3→2, Romanian Deadlift 3→2, −Bicep Curl, −Plank | Goblet Squat 2, Dumbbell Press 3, Seated Cable Row 3, Romanian Deadlift 2 |
| 45 | 44 | 44 | — | Goblet Squat 2→3, Romanian Deadlift 2→4, +Bicep Curl 2, +Plank 3 | Goblet Squat 3, Dumbbell Press 3, Seated Cable Row 3, Romanian Deadlift 4, Bicep Curl 2, Plank 3 [core] |
| 60 | 59 | 44 | 15 | +walk 15 min, Romanian Deadlift 4→3 | Goblet Squat 3, Dumbbell Press 3, Seated Cable Row 3, Romanian Deadlift 3, Bicep Curl 2, Plank 3 [core], Incline Treadmill Walk 15 min (optional) |
| 90 | 89 | 64 | 25 | +walk 25 min, Goblet Squat 3→4, Seated Cable Row 3→4, Romanian Deadlift 3→4, +Lat Pulldown 3, +Lateral Raise 3 | Goblet Squat 4, Dumbbell Press 3, Seated Cable Row 4, Romanian Deadlift 4, Bicep Curl 2, Plank 3 [core], Lat Pulldown 3, Lateral Raise 3, Incline Treadmill Walk 25 min (optional) |

#### Full Body B — stored as written: Split Squat 3, Incline Dumbbell Press 3, Lat Pulldown 3, Hip Thrust 3, Dumbbell Shoulder Press 3, Dead Bug 3 (~45 min)

Main lifts (never cut, full rest): Split Squat, Lat Pulldown, Dumbbell Shoulder Press, Dead Bug.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs stored: −Incline Dumbbell Press, −Hip Thrust | Split Squat 3, Lat Pulldown 3, Dumbbell Shoulder Press 3, Dead Bug 3 [core] |
| 45 | 44 | 44 | — | +Incline Dumbbell Press 3, +Hip Thrust 3 | Split Squat 3, Incline Dumbbell Press 3, Lat Pulldown 3, Hip Thrust 3, Dumbbell Shoulder Press 3, Dead Bug 3 [core] |
| 60 | 59 | 46 | 13 | +walk 13 min | Split Squat 3, Incline Dumbbell Press 3, Lat Pulldown 3, Hip Thrust 3, Dumbbell Shoulder Press 3, Dead Bug 3 [core], Incline Treadmill Walk 13 min (optional) |
| 90 | 89 | 64 | 25 | +walk 25 min, Incline Dumbbell Press 3→4, Lat Pulldown 3→4, Hip Thrust 3→4, +Seated Cable Row 3, +Bicep Curl 2 | Split Squat 3, Incline Dumbbell Press 4, Lat Pulldown 4, Hip Thrust 4, Dumbbell Shoulder Press 3, Dead Bug 3 [core], Seated Cable Row 3, Bicep Curl 2, Incline Treadmill Walk 25 min (optional) |

#### Full Body C — stored as written: Leg Press 3, Dumbbell Shoulder Press 3, Dumbbell Row 3, Leg Curl 3, Lateral Raise 2, Farmer Carry 3 (~41 min)

Main lifts (never cut, full rest): Leg Press, Dumbbell Shoulder Press, Dumbbell Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 28 | 28 | — | vs stored: −Leg Curl, −Lateral Raise, Farmer Carry 3→2 | Leg Press 3, Dumbbell Shoulder Press 3, Dumbbell Row 3, Farmer Carry 2 |
| 45 | 45 | 45 | — | Leg Press 3→4, Dumbbell Shoulder Press 3→4, +Leg Curl 3, +Lateral Raise 2, Farmer Carry 2→3 | Leg Press 4, Dumbbell Shoulder Press 4, Dumbbell Row 3, Leg Curl 3, Lateral Raise 2, Farmer Carry 3 |
| 60 | 59 | 42 | 17 | +walk 17 min, Leg Press 4→3, Dumbbell Shoulder Press 4→3 | Leg Press 3, Dumbbell Shoulder Press 3, Dumbbell Row 3, Leg Curl 3, Lateral Raise 2, Farmer Carry 3, Incline Treadmill Walk 17 min (optional) |
| 90 | 89 | 64 | 25 | +walk 25 min, Leg Press 3→4, +Incline Dumbbell Press 3, +Dead Bug 3, +Lat Pulldown 3 | Leg Press 4, Dumbbell Shoulder Press 3, Dumbbell Row 3, Leg Curl 3, Lateral Raise 2, Farmer Carry 3, Incline Dumbbell Press 3, Dead Bug 3 [core], Lat Pulldown 3, Incline Treadmill Walk 25 min (optional) |

### A vs B (Push, Pull, Legs)

| Push A | Push B | Pull A | Pull B | Legs A | Legs B |
|---|---|---|---|---|---|
| Dumbbell Press 3×6–10 | Incline Dumbbell Press 3×8–12 | Lat Pulldown 3×8–12 | Neutral-Grip Lat Pulldown 3×8–12 | Goblet Squat 3×6–10 | Leg Press 3×8–12 |
| Dumbbell Shoulder Press 3×8–12 | Machine Shoulder Press 3×8–12 | Seated Cable Row 3×8–12 | Chest-Supported Row 3×8–12 | Romanian Deadlift 3×8–12 | Hip Thrust 3×8–12 |
| Incline Dumbbell Press 3×8–12 | Pec Deck 3×10–15 | Dumbbell Row 3×8–12 | Single-Arm Cable Row 3×10–12 | Split Squat 3×8–12 | Walking Lunge 3×10–12 |
| Lateral Raise 3×12–20 | Cable Lateral Raise 3×12–20 | Face Pull 3×12–20 | Reverse Pec Deck 3×12–20 | Leg Curl 3×10–15 | Seated Leg Curl 3×10–15 |
| Tricep Pushdown 3×10–15 | Rope Pushdown 3×10–15 | Bicep Curl 3×10–15 | Incline Dumbbell Curl 3×10–12 | Standing Calf Raise 3×12–20 | Seated Calf Raise 3×12–20 |
| Overhead Tricep Extension 3×10–15 | Cable Crunch 3×10–15 | Hammer Curl 3×10–15 | Dead Bug 3×10–15 | Dead Bug 3×10–15 | Plank 3×30–60 s |
| Plank 3×30–60 s |  | Hanging Knee Raise 3×10–15 |  |  |  |

B shares at most two exercises with A (Push: Incline DB Press is the main lift on B and a secondary on A; Legs: Hip Thrust appears in Lower B, not Legs A).

### Weekly coverage by frequency

Patterns: squat, hinge, lunge, horizontal push, vertical push, horizontal pull, vertical pull, core.

| Days | Workouts | Missing patterns at 30 / 45 / 60 / 90 | Core survives at 30 in | Core at 45 in |
|---|---|---|---|---|
| 2 | Full Body A, Full Body B | none / none / none / none | Full Body B | Full Body A, Full Body B |
| 3 | Full Body A, Full Body B, Full Body C | none / none / none / none | Full Body B | Full Body A, Full Body B |
| 4 | Upper A, Lower A, Upper B, Lower B | none / none / none / none | Lower A | Lower A, Lower B |
| 5 | Push A, Pull A, Legs A, Upper B, Lower B | none / none / none / none | Legs A | Legs A, Lower B |
| 6 | Push A, Pull A, Legs A, Push B, Pull B, Legs B | none / none / none / none | Legs A, Pull B | Legs A, Push B, Pull B, Legs B |

No two frequencies share a rotation: 2 and 3 days are full-body, 4 is upper/lower, 5 is push/pull/legs + upper/lower, 6 is push/pull/legs A and B.

**Mixed lengths in one week.** Today’s override is supported, so a week can mix lengths. Core is only lost when every workout that still carries core at that length is shortened below it. Even a week done entirely at 30 keeps a core exercise at every frequency.

**Approved and built in:** Push/Pull/Legs B as drafted; Romanian Deadlift protected in Full Body A; the optional walk at 60 and 90 only; Full Body B now has Dumbbell Shoulder Press 3 × 8–12 instead of Tricep Pushdown, and at 30 it replaces the incline press (split squat, pulldown and Dead Bug stay).

**Validation (tests in `workout-duration.test.js`):** no session runs over its length; every 90 lands at 88–90; every frequency covers squat, hinge, lunge, horizontal and vertical push, horizontal and vertical pull, and core at all four lengths; core survives every possible mix of session lengths in a week, checked exhaustively; saved-60 and today-60 build the same session.

## Glute Builder — approved and applied (2026-11-30, migration `20261130153827`)

**Users today:** none. No account has Glute Builder active, no enrolment, no logged workout (checked 2026-11-29).

**What is wrong today.** The three lower workouts are each stored under 3–4 names (Glute A = Glute & Lower A = Session A = **Full Body Glute**; Glute B = Glute & Lower B = Session B; Glute C = Session C = **Glute Pump**), and all five upper names (Upper, Upper A, Upper B, **Upper Push**, **Upper Pull**) are one full-upper workout. So the 4-day week repeats the same upper day, Upper Push and Upper Pull are identical, Glute Pump is the squat day again, Full Body Glute is the hip-thrust day again with no upper work, and the 2- and 3-day weeks have no upper body at all.

**Approved:** the five new workouts, Glute A + Full Body Glute for 2 days and Glute A + Glute B + Full Body Glute for 3 days, and the optional walk at 90 only. **Rules:** never longer than the chosen length; at 30 the main lifts stay with full rest; longer sessions add useful lifting first. **Walk rule:** optional, at 90 minutes only, always the last item; it is added only when at least 8 minutes remain after the planned lifting, and it never runs past 15 minutes. When more than 15 minutes remain, the session shows its honest, shorter estimate instead of adding filler.

### Proposed new workouts (replace the copies)

- **Glute B — RDL lead (Hip Thrust replaces Cable Pull-Through):** Romanian Deadlift 4×6–10, Leg Press 3×8–12, Bulgarian Split Squat 3×8–10, Hip Thrust 3×8–12, Leg Curl 3×10–15, Standing Hip Abduction 3×15–20, Plank 3×30–60 s
- **Upper B (new):** Incline Dumbbell Press 3×8–12, Neutral-Grip Lat Pulldown 3×8–12, Chest-Supported Dumbbell Row 3×8–12, Lateral Raise 3×12–20, Hammer Curl 3×10–15, Overhead Tricep Extension 3×10–15, Dead Bug 3×10–15
- **Upper Push (new):** Dumbbell Press 3×8–12, Dumbbell Shoulder Press 3×8–12, Incline Dumbbell Press 3×10–12, Lateral Raise 3×12–20, Tricep Pushdown 3×10–15, Overhead Tricep Extension 2×10–15, Plank 3×30–60 s
- **Upper Pull (new):** Lat Pulldown 3×8–12, Seated Cable Row 3×8–12, Dumbbell Row 3×8–12, Face Pull 3×12–20, Bicep Curl 3×10–15, Hammer Curl 2×10–15, Dead Bug 3×10–15
- **Glute Pump (new):** Hip Thrust 3×12–15, Walking Lunge 3×12–15, Cable Pull-Through 3×15–20, Cable Kickback 3×15–20, Seated Hip Abduction 3×20–25
- **Full Body Glute (new):** Goblet Squat 3×10–12, Single-Leg Hip Thrust 3×10–12, Incline Dumbbell Press 3×8–12, Lat Pulldown 3×8–12, Seated Cable Row 3×8–12, Dumbbell Shoulder Press 2×8–12, Plank 3×30–60 s

### Schedules

| Days | Before (live in production today) | After (schedules.js change, merges after the apply) |
|---|---|---|
| 2 | Glute A, Glute B | Glute A, Full Body Glute |
| 3 | Glute A, Glute B, Glute C | Glute A, Glute B, Full Body Glute |
| 4 | Glute A, Upper A, Glute B, Upper B | Glute A, Upper A, Glute B, Upper B (same keys, new content) |
| 5 | Glute A, Upper Push, Glute B, Upper Pull, Glute Pump | Glute A, Upper Push, Glute B, Upper Pull, Glute Pump (same keys, new content) |
| 6 | Glute A, Upper Push, Glute B, Upper Pull, Glute Pump, Full Body Glute | Glute A, Upper Push, Glute B, Upper Pull, Glute Pump, Full Body Glute (same keys, new content) |

**Legacy names and records (checked before any change).** No user, enrolment or logged workout uses any Glute Builder session (2026-11-29). Nothing is renamed or deleted: every record and session name stays. Content changes only on the scheduled names (Glute B / Glute & Lower B, Upper B, Upper Push, Upper Pull, Glute Pump, Full Body Glute), and plans are stored only for scheduled names. The legacy names Session A/B/C and Upper keep their stored workouts and no plan, so an old link still opens the workout it always did. Glute C leaves the 3-day schedule and keeps its record. Other references found: `program-glute-builder.html` lists sessions from the schedules, so Glute C would drop off that page; three tests pin the Glute Builder schedules and are updated with the `schedules.js` change; the old `program_workouts` table still holds 15 linked Glute Builder rows, which nothing here touches.

### Per workout: full list at every length

#### Glute A — Hip Thrust lead — as written: Hip Thrust 4, Romanian Deadlift 3, Reverse Lunge 3, Leg Curl 3, Cable Kickback 3, Seated Hip Abduction 3, Dead Bug 3 (~52 min)

Main lifts: Hip Thrust, Romanian Deadlift.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs written: Reverse Lunge 3→2, −Leg Curl, −Cable Kickback, −Seated Hip Abduction, Dead Bug 3→2 | Hip Thrust 4, Romanian Deadlift 3, Reverse Lunge 2, Dead Bug 2 [core] |
| 45 | 44 | 44 | — | Reverse Lunge 2→3, +Cable Kickback 3, +Seated Hip Abduction 2, Dead Bug 2→3 | Hip Thrust 4, Romanian Deadlift 3, Reverse Lunge 3, Cable Kickback 3, Seated Hip Abduction 2, Dead Bug 3 [core] |
| 60 | 60 | 60 | — | +Leg Curl 4, Seated Hip Abduction 2→3, +Leg Extension 3 | Hip Thrust 4, Romanian Deadlift 3, Reverse Lunge 3, Leg Curl 4, Cable Kickback 3, Seated Hip Abduction 3, Dead Bug 3 [core], Leg Extension 3 |
| 90 | 90 | 76 | 14 | Hip Thrust 4→5, +Standing Calf Raise 3, +Cable Crunch 3, +walk 14 min | Hip Thrust 5, Romanian Deadlift 3, Reverse Lunge 3, Leg Curl 4, Cable Kickback 3, Seated Hip Abduction 3, Dead Bug 3 [core], Leg Extension 3, Standing Calf Raise 3, Cable Crunch 3, Incline Treadmill Walk 14 min (optional) |

#### Glute B — RDL lead (Hip Thrust replaces Cable Pull-Through) — as written: Romanian Deadlift 4, Leg Press 3, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 3, Standing Hip Abduction 3, Plank 3 (~55 min)

Main lifts: Romanian Deadlift, Leg Press, Hip Thrust.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 28 | 28 | — | vs written: −Bulgarian Split Squat, −Leg Curl, −Standing Hip Abduction, −Plank | Romanian Deadlift 4, Leg Press 3, Hip Thrust 3 |
| 45 | 45 | 45 | — | +Bulgarian Split Squat 3, +Standing Hip Abduction 2, +Plank 2 | Romanian Deadlift 4, Leg Press 3, Bulgarian Split Squat 3, Hip Thrust 3, Standing Hip Abduction 2, Plank 2 [core] |
| 60 | 59 | 59 | — | Leg Press 3→4, +Leg Curl 4, Standing Hip Abduction 2→3, Plank 2→3 | Romanian Deadlift 4, Leg Press 4, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 4, Standing Hip Abduction 3, Plank 3 [core] |
| 90 | 90 | 78 | 12 | +Leg Extension 3, +Seated Calf Raise 3, +Cable Crunch 3, +walk 12 min | Romanian Deadlift 4, Leg Press 4, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 4, Standing Hip Abduction 3, Plank 3 [core], Leg Extension 3, Seated Calf Raise 3, Cable Crunch 3, Incline Treadmill Walk 12 min (optional) |

#### Upper A — as written: Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3, Plank 3 (~56 min)

Main lifts: Dumbbell Press, Seated Cable Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 27 | 27 | — | vs written: Dumbbell Shoulder Press 3→2, −Lat Pulldown, −Face Pull, −Bicep Curl, −Tricep Pushdown, Plank 3→2 | Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 2, Plank 2 [core] |
| 45 | 44 | 44 | — | +Lat Pulldown 3, +Bicep Curl 2, +Tricep Pushdown 2, Plank 2→3 | Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 2, Lat Pulldown 3, Bicep Curl 2, Tricep Pushdown 2, Plank 3 [core] |
| 60 | 58 | 58 | — | Dumbbell Press 3→4, Dumbbell Shoulder Press 2→3, +Face Pull 3, Bicep Curl 2→3, Tricep Pushdown 2→3 | Dumbbell Press 4, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3, Plank 3 [core] |
| 90 | 89 | 76 | 13 | Seated Cable Row 3→4, Dumbbell Shoulder Press 3→4, Lat Pulldown 3→4, +Lateral Raise 3, +Hammer Curl 2, +walk 13 min | Dumbbell Press 4, Seated Cable Row 4, Dumbbell Shoulder Press 4, Lat Pulldown 4, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3, Plank 3 [core], Lateral Raise 3, Hammer Curl 2, Incline Treadmill Walk 13 min (optional) |

#### Upper B (new) — as written: Incline Dumbbell Press 3, Neutral-Grip Lat Pulldown 3, Chest-Supported Dumbbell Row 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Dead Bug 3 (~49 min)

Main lifts: Incline Dumbbell Press, Neutral-Grip Lat Pulldown.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs written: Chest-Supported Dumbbell Row 3→2, Lateral Raise 3→2, −Hammer Curl, −Overhead Tricep Extension, Dead Bug 3→2 | Incline Dumbbell Press 3, Neutral-Grip Lat Pulldown 3, Chest-Supported Dumbbell Row 2, Lateral Raise 2, Dead Bug 2 [core] |
| 45 | 44 | 44 | — | Chest-Supported Dumbbell Row 2→3, Lateral Raise 2→3, +Hammer Curl 2, +Overhead Tricep Extension 2, Dead Bug 2→3 | Incline Dumbbell Press 3, Neutral-Grip Lat Pulldown 3, Chest-Supported Dumbbell Row 3, Lateral Raise 3, Hammer Curl 2, Overhead Tricep Extension 2, Dead Bug 3 [core] |
| 60 | 59 | 59 | — | Incline Dumbbell Press 3→4, Neutral-Grip Lat Pulldown 3→4, Hammer Curl 2→3, Overhead Tricep Extension 2→3, +Face Pull 3 | Incline Dumbbell Press 4, Neutral-Grip Lat Pulldown 4, Chest-Supported Dumbbell Row 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Dead Bug 3 [core], Face Pull 3 |
| 90 | 90 | 79 | 11 | Chest-Supported Dumbbell Row 3→4, Lateral Raise 3→4, Hammer Curl 3→4, Overhead Tricep Extension 3→4, +Tricep Pushdown 2, +Seated Cable Row 3, +walk 11 min | Incline Dumbbell Press 4, Neutral-Grip Lat Pulldown 4, Chest-Supported Dumbbell Row 4, Lateral Raise 4, Hammer Curl 4, Overhead Tricep Extension 4, Dead Bug 3 [core], Face Pull 3, Tricep Pushdown 2, Seated Cable Row 3, Incline Treadmill Walk 11 min (optional) |

#### Upper Push (new) — as written: Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Overhead Tricep Extension 2, Plank 3 (~48 min)

Main lifts: Dumbbell Press, Dumbbell Shoulder Press.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 26 | 26 | — | vs written: −Incline Dumbbell Press, Lateral Raise 3→2, −Tricep Pushdown, −Overhead Tricep Extension, Plank 3→2 | Dumbbell Press 3, Dumbbell Shoulder Press 3, Lateral Raise 2, Plank 2 [core] |
| 45 | 43 | 43 | — | +Incline Dumbbell Press 3, Lateral Raise 2→3, +Tricep Pushdown 3, Plank 2→3 | Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Plank 3 [core] |
| 60 | 59 | 59 | — | Dumbbell Press 3→4, Dumbbell Shoulder Press 3→4, Lateral Raise 3→4, +Overhead Tricep Extension 2, +Face Pull 3 | Dumbbell Press 4, Dumbbell Shoulder Press 4, Incline Dumbbell Press 3, Lateral Raise 4, Tricep Pushdown 3, Overhead Tricep Extension 2, Plank 3 [core], Face Pull 3 |
| 90 | 89 | 78 | 11 | Incline Dumbbell Press 3→4, Tricep Pushdown 3→4, Overhead Tricep Extension 2→3, +Triceps Kickback 3, +Cable Lateral Raise 3, +walk 11 min | Dumbbell Press 4, Dumbbell Shoulder Press 4, Incline Dumbbell Press 4, Lateral Raise 4, Tricep Pushdown 4, Overhead Tricep Extension 3, Plank 3 [core], Face Pull 3, Triceps Kickback 3, Cable Lateral Raise 3, Incline Treadmill Walk 11 min (optional) |

#### Upper Pull (new) — as written: Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 2, Dead Bug 3 (~47 min)

Main lifts: Lat Pulldown, Seated Cable Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 30 | 30 | — | vs written: Dumbbell Row 3→2, Face Pull 3→2, −Bicep Curl, −Hammer Curl, Dead Bug 3→2 | Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 2, Face Pull 2, Dead Bug 2 [core] |
| 45 | 42 | 42 | — | Dumbbell Row 2→3, Face Pull 2→3, +Bicep Curl 3, Dead Bug 2→3 | Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Dead Bug 3 [core] |
| 60 | 59 | 59 | — | Lat Pulldown 3→4, Seated Cable Row 3→4, +Hammer Curl 3, +Reverse Pec Deck 3 | Lat Pulldown 4, Seated Cable Row 4, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 3, Dead Bug 3 [core], Reverse Pec Deck 3 |
| 90 | 85 | 70 | 15 | Face Pull 3→4, Bicep Curl 3→4, +Incline Dumbbell Curl 3, +walk 15 min | Lat Pulldown 4, Seated Cable Row 4, Dumbbell Row 3, Face Pull 4, Bicep Curl 4, Hammer Curl 3, Dead Bug 3 [core], Reverse Pec Deck 3, Incline Dumbbell Curl 3, Incline Treadmill Walk 15 min (optional) |

#### Glute Pump (new) — as written: Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 3, Seated Hip Abduction 3 (~34 min)

Main lifts: Hip Thrust, Walking Lunge.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 29 | 29 | — | vs written: Cable Kickback 3→2, Seated Hip Abduction 3→2 | Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 2, Seated Hip Abduction 2 |
| 45 | 44 | 44 | — | Cable Kickback 2→3, Seated Hip Abduction 2→3, +Leg Curl 3, +Leg Extension 3 | Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 3, Seated Hip Abduction 3, Leg Curl 3, Leg Extension 3 |
| 60 | 57 | 57 | — | Leg Curl 3→4, +Standing Calf Raise 3, +Dead Bug 3 | Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 3, Seated Hip Abduction 3, Leg Curl 4, Leg Extension 3, Standing Calf Raise 3, Dead Bug 3 [core] |
| 90 | 74 | 59 | 15 | +walk 15 min | Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 3, Seated Hip Abduction 3, Leg Curl 4, Leg Extension 3, Standing Calf Raise 3, Dead Bug 3 [core], Incline Treadmill Walk 15 min (optional) |

#### Full Body Glute (new) — as written: Goblet Squat 3, Single-Leg Hip Thrust 3, Incline Dumbbell Press 3, Lat Pulldown 3, Seated Cable Row 3, Dumbbell Shoulder Press 2, Plank 3 (~50 min)

Main lifts: Goblet Squat, Single-Leg Hip Thrust, Incline Dumbbell Press, Seated Cable Row.

| Length | Total | Lifting | Walk | Change vs shorter | Full workout |
|---|---|---|---|---|---|
| 30 | 29 | 29 | — | vs written: Goblet Squat 3→2, Single-Leg Hip Thrust 3→2, −Lat Pulldown, Seated Cable Row 3→2, −Dumbbell Shoulder Press, Plank 3→2 | Goblet Squat 2, Single-Leg Hip Thrust 2, Incline Dumbbell Press 3, Seated Cable Row 2, Plank 2 [core] |
| 45 | 45 | 45 | — | Goblet Squat 2→3, Single-Leg Hip Thrust 2→3, +Lat Pulldown 2, Seated Cable Row 2→3, +Dumbbell Shoulder Press 2 | Goblet Squat 3, Single-Leg Hip Thrust 3, Incline Dumbbell Press 3, Lat Pulldown 2, Seated Cable Row 3, Dumbbell Shoulder Press 2, Plank 2 [core] |
| 60 | 60 | 60 | — | Goblet Squat 3→4, Lat Pulldown 2→3, Dumbbell Shoulder Press 2→3, Plank 2→3, +Lateral Raise 3 | Goblet Squat 4, Single-Leg Hip Thrust 3, Incline Dumbbell Press 3, Lat Pulldown 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Plank 3 [core], Lateral Raise 3 |
| 90 | 90 | 81 | 9 | +Face Pull 3, +Bicep Curl 2, +Tricep Pushdown 2, +Standing Calf Raise 3, +walk 9 min | Goblet Squat 4, Single-Leg Hip Thrust 3, Incline Dumbbell Press 3, Lat Pulldown 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Plank 3 [core], Lateral Raise 3, Face Pull 3, Bicep Curl 2, Tricep Pushdown 2, Standing Calf Raise 3, Incline Treadmill Walk 9 min (optional) |

### Weekly coverage (proposed schedules)

| Days | Missing patterns at 30 / 45 / 60 / 90 | Direct glute sets per week at 30 / 45 / 60 / 90 | Compound glute sets (squat, hinge, lunge) at 30 / 45 / 60 / 90 |
|---|---|---|---|
| 2 | vertical push+vertical pull / none / none / none | 6 / 12 / 13 / 14 | 7 / 9 / 10 / 10 |
| 3 | vertical push+vertical pull / none / none / none | 9 / 17 / 19 / 20 | 14 / 19 / 21 / 21 |
| 4 | none / none / none / none | 7 / 14 / 16 / 17 | 12 / 16 / 17 / 17 |
| 5 | none / none / none / none | 17 / 26 / 28 / 29 | 15 / 19 / 20 / 20 |
| 6 | none / none / none / none | 19 / 29 / 31 / 32 | 17 / 22 / 24 / 24 |

Direct glute sets: hip thrusts, single-leg hip thrusts, glute bridges, kickbacks, pull-throughs, abductions and back extensions. Compound glute sets: squats, goblet squats, leg press, RDLs, lunges, split squats and step-ups. At 30 the 2- and 3-day weeks have no overhead press or pulldown (those return at 45) but always keep the incline press and the seated cable row, in every mix of lengths. Core survives every possible mix of lengths at every frequency (checked exhaustively).

### Glute volume review (2026-11-30)

**How sets are counted.** One working set counts once, whether it is bilateral or unilateral: a set of single-leg hip thrusts, kickbacks, step-ups or split squats done on both legs counts as 1 set, not 2. Warm-up sets and the walk never count.

**What changed.** Each lower day used to grow by adding more thrusts, kickbacks, pull-throughs, abductions, bridges and extra RDL sets. Now the longer versions add hamstrings (leg curl), quads (leg extension), calves and core instead, and Full Body Glute adds upper-body work. The only extra glute set left is one more Hip Thrust on Glute A (its main lift), and it lands only at 90. Glute Pump never grows its glute work, so it stays the light day before Full Body Glute.

| Week | Before (direct + compound) at 45 / 60 / 90 | Now at 45 / 60 / 90 |
|---|---|---|
| 5 days | 32 + 20 / 41 + 22 / 52 + 25 | 26 + 19 / 28 + 20 / 29 + 20 |
| 6 days | 35 + 23 / 48 + 26 / 62 + 29 | 29 + 22 / 31 + 24 / 32 + 24 |

Per workout now (direct + compound glute sets):

| Workout | 30 | 45 | 60 | 90 |
|---|---|---|---|---|
| Glute A | 4 + 5 (30 min) | 9 + 6 (44 min) | 10 + 6 (60 min) | 11 + 6 (90 min) |
| Glute B | 3 + 7 (28 min) | 5 + 10 (45 min) | 6 + 11 (59 min) | 6 + 11 (90 min) |
| Glute Pump | 10 + 3 (29 min) | 12 + 3 (44 min) | 12 + 3 (57 min) | 12 + 3 (74 min) |
| Full Body Glute | 2 + 2 (29 min) | 3 + 3 (45 min) | 3 + 4 (60 min) | 3 + 4 (90 min) |

**Glute Bridge burnout removed from Glute Pump (approved 2026-11-30).** It repeated the hip thrust done earlier in the same session. Pump is now Hip Thrust, Walking Lunge, Cable Pull-Through, Cable Kickback and Seated Hip Abduction, 12 direct sets as written. At 90 it estimates 74 minutes (59 lifting + the optional 15-minute walk) because it adds no glute work and the walk is capped at 15. Train shows that estimate on the preview before starting ("About 74 min"). The extra sentence "This workout runs about 74 min, shorter than the 90 you picked" was removed on 2026-12-01 (owner decision): the estimate already says it, and the plans keep sessions close to the chosen length.

### 6-day week, including the week boundary

The app runs the schedule as a rotation, so the order below repeats with no fixed weekdays. With one rest day after day 6:

| Day | Workout | Heavy lower lift | Direct glute sets at 60 |
|---|---|---|---|
| 1 | Glute A | Hip Thrust 4×6–12, RDL | 10 |
| 2 | Upper Push | — | 0 |
| 3 | Glute B | RDL 4×6–10, Leg Press | 6 |
| 4 | Upper Pull | — | 0 |
| 5 | Glute Pump | none (12–25 reps, 45–75 s rest) | 12 |
| 6 | Full Body Glute | Goblet Squat, Single-Leg Hip Thrust (moderate) | 3 |
| 7 | Rest | — | — |
| 8 (= day 1) | Glute A | Hip Thrust 4×6–12, RDL | — |

Glute Pump and Full Body Glute fall on back-to-back days, but neither has a heavy hip thrust or RDL: Pump is light and high-rep, and Full Body Glute is moderate single-leg and goblet work. The heavy days (Glute A, Glute B) are always two days apart and have a rest day before the next Glute A. Someone who trains six days in a row with no rest day would go Full Body Glute straight into Glute A. That is acceptable because Full Body Glute has no heavy hinge. Days 5 and 6 stay in this order (approved 2026-11-30).

### Status

**Approved 2026-11-30:** the 30-minute priorities (row in Full Body Glute, Hip Thrust in Glute B), the 45/60/90 tables above, removing the Glute Pump bridge, Glute Pump's shorter 74-minute estimate at 90, and days 5 and 6 in their current order.

**Applied 2026-11-30 as migration `20261130153827`** (`supabase/migrations/20261130153827_phase_439g_glute_builder_length.sql`, generated from the fixture by `benchmarks/glute-builder-sql.js`). Before applying: a rollback-only run stored all 10 plans with no mismatches, and a re-check found no Glute Builder user, enrolment, logged workout or progression and live workouts identical to the validated snapshot. After applying: all 10 plans and revised workouts match the validated hashes, the legacy names (Session A/B/C, Upper, Glute C) match their baseline with no plan, and the 15 old `program_workouts` rows are unchanged. The `schedules.js` 2- and 3-day change merged after the apply.

## Rollout tracker

Updated 2026-12-30. Every length and workout: [pre-workout-sheet/program-coverage.md](pre-workout-sheet/program-coverage.md).
The app now never runs over the chosen length, so the 2-minute allowance above no longer applies on screen.

✓ = all four lengths validated and live · ◐ = validated, something pending · — = not started ·
✗ = schedule fix needed first.

| Program | 2 | 3 | 4 | 5 | 6 | Note |
|---|---|---|---|---|---|---|
| Muscle Gain (pilot) | ✓ | ✓ | ✓ | ✓ | ✓ | all four lengths validated at every day count |
| 90-Day Fat Loss Blueprint | ✓ | ✓ | ✓ | ✓ | ✓ | applied 2026-11-29 (`20261129061351`); stored plans verified against the fixture |
| Glute Builder | ✓ | ✓ | ✓ | ✓ | ✓ | applied 2026-11-30 (`20261130153827`); 2/3-day schedules use Full Body Glute |
| Home Strength | ◐ | ◐ | ◐ | ◐ | ◐ | plans ready, `training_2_length_plans_live.sql` pending |
| Bodyweight Foundations | ◐ | ◐ | ◐ | ◐ | ◐ | same migration; Mobility & Recovery has no 90 |
| Bodyweight Fat Loss | ◐ | ◐ | ✗ | ✗ | ✗ | draft; plans ready (`training_2_length_plans_drafts.sql`); same four at 4–6 days |
| Advanced Muscle | ◐ | ◐ | ◐ | ◐ | ◐ | plans ready for today's four workouts; new splits in PR #143 need their own |
| Advanced Fat Loss | ◐ | ◐ | ◐ | ◐ | ◐ | plans ready, same live migration |
| Advanced Home Strength | ◐ | ◐ | ◐ | ◐ | ◐ | draft; plans ready for today's four workouts; new splits in PR #143 |
| Home Fat Loss | ✗ | ✗ | ✗ | ✗ | ✗ | not built yet |
