# Adaptive Programs — Phase 4 review package: Muscle Gain home workouts (DRAFT)

> **Generated** by `node benchmarks/muscle-gain-home-report.js --write` from the draft in
> `benchmarks/muscle-gain-home.js`. Do not edit by hand; `muscle-gain-home.test.js` fails if this
> file differs from a fresh run. **Nothing here is published:** no page loads these workouts, no
> migration writes them, and no production Program is changed (roadmap 4.3.9H, plan §7).

## 1. Result

| Check | Result |
|---|---|
| Workouts | 13 (one per scheduled Muscle Gain session; legacy Push/Pull/Legs stay gym-only) |
| Matrix | 2560 weekly runs = 2 levels × 5 day counts × 4 lengths × 64 equipment combinations |
| Hard checks, full volume | 2560 / 2560 pass |
| Hard checks, beginner first-two-weeks ramp | 2560 / 2560 pass |
| Longest session over its length | 2 min (limit 2) |
| reviewSlots gate (§10.16) | 0 errors in all 13 workouts |
| Weeks with review triggers | 1160 / 2560 — none for the reference kit or a fully equipped home |

Hard checks: every exercise possible with the combination; the gym schedule for each day count;
every session within its length (+2 min); no unresolved exercise; no exercise twice in a session;
no weight or progression carried between exercises; every exercise known to the catalog.

## 2. Decisions for Effi

1. **Moved sets give way when a session runs long.** The approved rule is that an adapted session
   that runs over its length is flagged, never cut, and that still holds for every programmed set.
   The only thing the engine removes is sets *it* moved onto another lift (move_sets): they use spare
   time only, so when a session would run long they come off first, newest first, and each is listed.
   This happens in 456 of 6656 distinct adapted sessions; no programmed set is ever trimmed. Approve, or
   prefer flagging those sessions too.
2. **Related replacements** (a different movement for the same muscles, shown apart in Swap):
   Close-Grip Bench Press → Bench Dip; Face Pull → Band Pull-Apart; and Chin-Up → Dumbbell Row when there is no pull-up bar, no bands and no row in the session.
3. **Beginners with a pull-up bar but no bands** get Chin-Ups as written (5–10 reps), because the
   beginner option (Band Lat Pulldown) needs bands. Accept, or add an assisted/negative chin-up to the catalog.
4. **Catalog gaps** (each needs its own approval; nothing added here): a second dumbbell-only back
   exercise (Dumbbell Bent-Over Row or Renegade Row), a dumbbell hamstring curl, and a loaded
   Dumbbell Hip Thrust (the draft uses a single-leg glute bridge with a dumbbell on the hip).
5. **Review triggers** in §6: accept as explained, or choose the listed fix.

## 3. Programming rules used

- The home Routine is written for a fully equipped home (kit D). Less equipment is handled by the
  engine: the next ranked option, then the slot's fallback (move up to +2 sets onto a lift already in
  the session, an authored alternative, or a written skip reason). It never substitutes a different
  target muscle and never lists an exercise twice in a session.
- Sets and rest follow the gym session, so weekly sets and the length plan carry over. Rep ranges are
  set for dumbbells (about 50 lb a hand at most): heavy barbell ranges move up so the top of the range
  stays reachable and progression can ask for more weight. Weights and progression never transfer.
- Every option and fallback passes the shared suitability rule (`classifySuitability`).
- Beginners get the beginner option where written, the starting-volume ramp in their first two weeks,
  and the exercise as written when the beginner option needs equipment they don't have.

## 4. The 13 workouts beside the gym version

Kits: **D** fully equipped (dumbbells, bench, bands, door anchor, sliders, pull-up bar, step), **C** reference kit (dumbbells, bench, bands, door anchor, sliders), **B** dumbbells + bench, **A** dumbbells only.
Suitability is the gym exercise → home exercise class. Session tables show kits C and A; kit D equals C
plus chin-ups/hanging raises where written.

### Full A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10 | Dumbbell Squat | 10–15 | 150s | close |  | Goblet Squat 10–15 |  |
| 2 | Bench Press 4×5–10 | Dumbbell Press | 8–12 | 150s | close | Dumbbell Floor Press |  |  |
| 3 | Barbell Row 4×6–10 | Chest-Supported Dumbbell Row | 8–12 | 150s | close | Dumbbell Row |  |  |
| 4 | Romanian Deadlift 3×8–12 | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 5 | Bicep Curl 3×10–15 | Bicep Curl | 10–15 | 60s | same |  |  |  |
| 6 | Tricep Pushdown 3×10–15 | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 7 | Plank 3×30–60 s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Lat Pulldown 3×8–12 | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 | sets move to Chest-Supported Dumbbell Row (+2 max); if absent, Dumbbell Row |
| +2 | Lateral Raise 3×12–20 | Lateral Raise | 12–20 | 60s | same |  |  |  |
| +3 | Standing Calf Raise 3×12–20 | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells; dumbbells + flat bench; dumbbells + bench; bands + door anchor; pull-up bar.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 31 | C | Dumbbell Squat 3 · Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 | 31 |
| 30 | 31 | A | Dumbbell Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 3 | 31 |
| 45 | 46 | C | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 2 | 46 |
| 45 | 46 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Romanian Deadlift 2 | 46 |
| 60 | 60 | C | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 3 · Bicep Curl 3 · Band Triceps Extension 3 | 60 |
| 60 | 60 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Romanian Deadlift 3 · Bicep Curl 3 · Triceps Kickback 3 | 60 |
| 90 | 87 | C | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 4 · Bicep Curl 3 · Band Triceps Extension 3 · Plank 3 · Band Lat Pulldown 3 · Lateral Raise 3 · Standing Dumbbell Calf Raise 3 | 87 |
| 90 | 87 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Row 6 · Dumbbell Romanian Deadlift 4 · Bicep Curl 3 · Triceps Kickback 3 · Plank 3 · Lateral Raise 3 · Standing Dumbbell Calf Raise 3 | 87 |

### Full B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bulgarian Split Squat 3×8–10 | Bulgarian Split Squat | 8–12 | 120s | same | Walking Lunge |  |  |
| 2 | Overhead Press 3×6–10 | Dumbbell Shoulder Press | 8–12 | 120s | close |  |  |  |
| 3 | Lat Pulldown 3×6–10 | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 | sets move to Chest-Supported Dumbbell Row (+2 max); if absent, Dumbbell Row |
| 4 | Romanian Deadlift 3×8–12 | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 5 | Lateral Raise 3×12–20 | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 6 | Dead Bug 3×10–15 | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Barbell Row 3×6–10 | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Row |  |  |
| +2 | Incline Dumbbell Press 3×8–12 | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +3 | Hammer Curl 3×10–15 | Hammer Curl | 10–15 | 60s | same |  |  |  |
| +4 | Overhead Tricep Extension 3×10–15 | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| +5 | Standing Calf Raise 3×12–20 | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells + flat bench or dumbbells + step; dumbbells; pull-up bar; dumbbells + bench.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 32 | C | Bulgarian Split Squat 2 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Dumbbell Romanian Deadlift 2 · Dead Bug 2 | 32 |
| 30 | 32 | A | Walking Lunge 2 · Dumbbell Shoulder Press 3 · Dumbbell Row 3 · Dumbbell Romanian Deadlift 2 · Dead Bug 2 | 32 |
| 45 | 45 | C | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 | 45 |
| 45 | 45 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Row 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 | 45 |
| 60 | 54 | C | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 · Chest-Supported Dumbbell Row 3 | 54 |
| 60 | 54 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 · Dumbbell Row 5 | 53 |
| 90 | 82 | C | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Dumbbell Romanian Deadlift 4 · Lateral Raise 4 · Dead Bug 3 · Chest-Supported Dumbbell Row 3 · Incline Dumbbell Press 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Standing Dumbbell Calf Raise 3 | 82 |
| 90 | 82 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Romanian Deadlift 4 · Lateral Raise 4 · Dead Bug 3 · Dumbbell Row 5 · Dumbbell Floor Press 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Standing Dumbbell Calf Raise 3 | 81 |

### Full C

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Leg Press 3×8–12 | Goblet Squat | 10–15 | 120s | close |  |  |  |
| 2 | Incline Dumbbell Press 3×8–12 | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 3 | Seated Cable Row 3×8–12 | Chest-Supported Dumbbell Row | 8–12 | 90s | close | Dumbbell Row |  |  |
| 4 | Face Pull 3×15–20 | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 5 | Leg Curl 3×10–15 | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2 max); if absent, skipped |
| 6 | Farmer Carry 3×30–40 s | Farmer Carry | 30–40 s | 60s | same |  |  |  |
| +1 | Romanian Deadlift 3×8–12 | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| +2 | Lat Pulldown 3×8–12 | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 | sets move to Chest-Supported Dumbbell Row (+2 max); if absent, Dumbbell Row |
| +3 | Bicep Curl 3×10–15 | Bicep Curl | 10–15 | 60s | same |  |  |  |
| +4 | Tricep Pushdown 3×10–15 | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| +5 | Lateral Raise 3×12–20 | Lateral Raise | 12–20 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells; dumbbells + bench; bands; sliders; pull-up bar; bands + door anchor.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 29 | C | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Slider Leg Curl 2 | 29 |
| 30 | 29 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 3 | 26 |
| 45 | 43 | C | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 | 43 |
| 45 | 43 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 3 · Rear Delt Fly 3 · Farmer Carry 3 | 37 |
| 60 | 57 | C | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 · Band Lat Pulldown 3 | 57 |
| 60 | 57 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 5 · Rear Delt Fly 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 5 | 54 |
| 90 | 77 | C | Goblet Squat 4 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 · Band Lat Pulldown 3 · Bicep Curl 3 · Band Triceps Extension 3 · Lateral Raise 3 | 77 |
| 90 | 77 | A | Goblet Squat 4 · Dumbbell Floor Press 3 · Dumbbell Row 5 · Rear Delt Fly 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 5 · Bicep Curl 3 · Triceps Kickback 3 · Lateral Raise 3 | 74 |

### Upper A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bench Press 4×6–10 | Dumbbell Press | 8–12 | 150s | close | Dumbbell Floor Press |  |  |
| 2 | Barbell Row 4×6–10 | Chest-Supported Dumbbell Row | 8–12 | 150s | close | Dumbbell Row |  |  |
| 3 | Dumbbell Shoulder Press 3×8–12 | Dumbbell Shoulder Press | 8–12 | 90s | same |  |  |  |
| 4 | Lat Pulldown 3×8–12 | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 | sets move to Chest-Supported Dumbbell Row (+2 max); if absent, Dumbbell Row |
| 5 | Face Pull 3×12–20 | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 6 | Bicep Curl 3×10–15 | Bicep Curl | 10–15 | 60s | same |  |  |  |
| 7 | Tricep Pushdown 3×10–15 | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 8 | Plank 3×30–60 s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Incline Dumbbell Press 3×8–12 | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +2 | Lateral Raise 3×12–20 | Lateral Raise | 12–20 | 60s | same |  |  |  |
| +3 | Hammer Curl 2×10–15 | Hammer Curl | 10–15 | 60s | same |  |  |  |
| +4 | Overhead Tricep Extension 2×10–15 | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells + flat bench; dumbbells + bench; dumbbells; pull-up bar; bands; bands + door anchor.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 31 | C | Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Dumbbell Shoulder Press 2 · Band Lat Pulldown 2 | 31 |
| 30 | 31 | A | Dumbbell Floor Press 3 · Dumbbell Row 4 · Dumbbell Shoulder Press 2 | 30 |
| 45 | 46 | C | Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Shoulder Press 2 · Band Lat Pulldown 2 · Bicep Curl 2 · Band Triceps Extension 2 | 46 |
| 45 | 46 | A | Dumbbell Floor Press 4 · Dumbbell Row 5 · Dumbbell Shoulder Press 2 · Bicep Curl 2 · Triceps Kickback 2 | 45 |
| 60 | 60 | C | Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Band Pull-Apart 3 · Bicep Curl 3 · Band Triceps Extension 3 | 60 |
| 60 | 60 | A | Dumbbell Floor Press 4 · Dumbbell Row 6 · Dumbbell Shoulder Press 3 · Rear Delt Fly 3 · Bicep Curl 3 · Triceps Kickback 3 | 60 |
| 90 | 86 | C | Dumbbell Press 5 · Chest-Supported Dumbbell Row 5 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Band Pull-Apart 3 · Bicep Curl 3 · Band Triceps Extension 3 · Plank 3 · Incline Dumbbell Press 3 · Lateral Raise 3 | 86 |
| 90 | 86 | A | Dumbbell Floor Press 5 · Dumbbell Row 7 · Dumbbell Shoulder Press 3 · Rear Delt Fly 3 · Bicep Curl 3 · Triceps Kickback 3 · Plank 3 · Push-Up 3 · Lateral Raise 3 | 86 |

### Lower A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10 | Dumbbell Squat | 10–15 | 180s | close |  | Goblet Squat 10–15 |  |
| 2 | Romanian Deadlift 4×6–10 | Dumbbell Romanian Deadlift | 8–12 | 120s | close |  |  |  |
| 3 | Reverse Lunge 3×8–12 | Reverse Lunge | 8–12 | 90s | same |  |  |  |
| 4 | Leg Curl 3×10–15 | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2 max); if absent, skipped |
| 5 | Leg Extension 3×12–15 | Band Leg Extension | 12–20 | 60s | close |  |  | sets move to Dumbbell Squat (+2 max) |
| 6 | Standing Calf Raise 4×12–20 | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |
| 7 | Dead Bug 3×10–15 | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Hip Thrust 3×10–15 | Single-Leg Glute Bridge | 10–15 | 90s | close |  | Glute Bridge 12–20 |  |
| +2 | Seated Calf Raise 3×12–20 | Single-Leg Dumbbell Calf Raise | 10–15 | 60s | close |  | Standing Bodyweight Calf Raise 15–20 |  |
| +3 | Hanging Knee Raise 3×10–15 | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; pull-up bar.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 30 | C | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Slider Leg Curl 2 · Dead Bug 2 | 30 |
| 30 | 30 | A | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 5 · Dead Bug 2 | 31 |
| 45 | 47 | C | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 2 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 47 |
| 45 | 47 | A | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 5 · Reverse Lunge 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 46 |
| 60 | 61 | C | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 61 |
| 60 | 61 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 6 · Reverse Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 59 |
| 90 | 85 | C | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Slider Leg Curl 4 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 3 | 85 |
| 90 | 85 | A | Dumbbell Squat 7 · Dumbbell Romanian Deadlift 6 · Reverse Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 3 | 85 |

### Upper B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Incline Dumbbell Press 4×6–10 | Incline Dumbbell Press | 8–12 | 150s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 2 | Seated Cable Row 4×8–12 | Chest-Supported Dumbbell Row | 8–12 | 90s | close | Dumbbell Row |  |  |
| 3 | Lat Pulldown 3×6–10 | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 | sets move to Chest-Supported Dumbbell Row (+2 max); if absent, Dumbbell Row |
| 4 | Lateral Raise 3×12–20 | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 5 | Hammer Curl 3×10–15 | Hammer Curl | 10–15 | 60s | same |  |  |  |
| 6 | Overhead Tricep Extension 3×10–15 | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| 7 | Plank 3×30–60 s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Cable Fly 3×12–15 | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Incline Dumbbell Press (+2 max) |
| +2 | Face Pull 3×15–20 | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| +3 | Straight-Arm Pulldown 2×12–15 | Dumbbell Pullover | 12–15 | 60s | close |  |  | sets move to Chest-Supported Dumbbell Row (+2 max) |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells + bench; pull-up bar; dumbbells; dumbbells + flat bench; bands.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 30 | C | Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 4 · Band Lat Pulldown 2 · Lateral Raise 2 | 30 |
| 30 | 30 | A | Dumbbell Floor Press 3 · Dumbbell Row 6 · Lateral Raise 2 | 31 |
| 45 | 46 | C | Incline Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Band Lat Pulldown 3 · Lateral Raise 3 · Hammer Curl 2 · Overhead Tricep Extension 2 | 46 |
| 45 | 46 | A | Dumbbell Floor Press 4 · Dumbbell Row 6 · Lateral Raise 3 · Hammer Curl 2 · Overhead Tricep Extension 2 | 44 |
| 60 | 57 | C | Incline Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Band Lat Pulldown 3 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 | 57 |
| 60 | 57 | A | Dumbbell Floor Press 4 · Dumbbell Row 6 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 | 55 |
| 90 | 80 | C | Incline Dumbbell Press 5 · Chest-Supported Dumbbell Row 4 · Band Lat Pulldown 4 · Lateral Raise 4 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 · Dumbbell Fly 3 · Band Pull-Apart 3 · Dumbbell Pullover 2 | 80 |
| 90 | 80 | A | Dumbbell Floor Press 7 · Dumbbell Row 6 · Lateral Raise 4 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 · Rear Delt Fly 3 | 73 |

### Lower B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Leg Press 4×6–10 | Goblet Squat | 10–15 | 120s | close |  |  |  |
| 2 | Romanian Deadlift 3×8–12 | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 3 | Bulgarian Split Squat 3×8–10 | Bulgarian Split Squat | 8–12 | 120s | same | Walking Lunge |  |  |
| 4 | Hip Thrust 3×10–15 | Single-Leg Glute Bridge | 10–15 | 90s | close |  | Glute Bridge 12–20 |  |
| 5 | Leg Curl 3×10–15 | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2 max); if absent, skipped |
| 6 | Seated Calf Raise 4×12–20 | Single-Leg Dumbbell Calf Raise | 10–15 | 60s | close |  | Standing Bodyweight Calf Raise 15–20 |  |
| 7 | Hanging Knee Raise 3×10–15 | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Leg Extension 3×12–15 | Band Leg Extension | 12–20 | 60s | close |  |  | sets move to Goblet Squat (+2 max) |
| +2 | Standing Calf Raise 2×12–20 | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |
| +3 | Dead Bug 3×10–15 | Dead Bug | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells; dumbbells + flat bench or dumbbells + step; sliders; pull-up bar; bands + door anchor + flat bench or bands + door anchor + sturdy_chair.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 32 | C | Goblet Squat 3 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 2 · Single-Leg Glute Bridge 2 · Slider Leg Curl 2 | 32 |
| 30 | 32 | A | Goblet Squat 3 · Dumbbell Romanian Deadlift 4 · Walking Lunge 2 · Single-Leg Glute Bridge 2 | 30 |
| 45 | 46 | C | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Single-Leg Glute Bridge 3 · Slider Leg Curl 3 · Single-Leg Dumbbell Calf Raise 2 | 46 |
| 45 | 46 | A | Goblet Squat 4 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 2 | 45 |
| 60 | 56 | C | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Single-Leg Glute Bridge 3 · Slider Leg Curl 3 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 | 56 |
| 60 | 56 | A | Goblet Squat 4 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 | 55 |
| 90 | 77 | C | Goblet Squat 5 · Dumbbell Romanian Deadlift 4 · Bulgarian Split Squat 3 · Single-Leg Glute Bridge 3 · Slider Leg Curl 3 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 77 |
| 90 | 77 | A | Goblet Squat 7 · Dumbbell Romanian Deadlift 6 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 76 |

### Push A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bench Press 4×5–10 | Dumbbell Press | 8–12 | 180s | close | Dumbbell Floor Press |  |  |
| 2 | Overhead Press 3×6–10 | Dumbbell Shoulder Press | 8–12 | 120s | close |  |  |  |
| 3 | Lateral Raise 3×12–20 | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 4 | Cable Fly 3×12–15 | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Dumbbell Press (+2 max) |
| 5 | Tricep Pushdown 3×10–15 | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 6 | Overhead Tricep Extension 2×10–15 | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| 7 | Plank 3×30–60 s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Incline Dumbbell Press 3×8–12 | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +2 | Dumbbell Shoulder Press 2×8–12 | Arnold Press | 8–12 | 90s | close |  |  |  |
| +3 | Incline Treadmill Walk 1×10–15 min | Brisk Walk | 10–15 min | — | close |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells + flat bench; dumbbells; bands + door anchor; dumbbells + bench.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 30 | C | Dumbbell Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Band Triceps Extension 2 | 30 |
| 30 | 30 | A | Dumbbell Floor Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Triceps Kickback 2 | 30 |
| 45 | 47 | C | Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 | 47 |
| 45 | 47 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 | 45 |
| 60 | 54 | C | Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 · Plank 3 | 54 |
| 60 | 54 | A | Dumbbell Floor Press 6 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 · Plank 3 | 56 |
| 90 | 90 | C | Dumbbell Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 3 · Plank 3 · Incline Dumbbell Press 3 · Arnold Press 2 · Brisk Walk 1 | 90 |
| 90 | 90 | A | Dumbbell Floor Press 7 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Triceps Kickback 3 · Overhead Tricep Extension 3 · Plank 3 · Push-Up 3 · Arnold Press 2 · Brisk Walk 1 | 92 |

### Pull A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Lat Pulldown 4×5–10 | Chin-Up | 5–10 | 120s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 | sets move to Chest-Supported Dumbbell Row (+2 max); if absent, Dumbbell Row |
| 2 | Barbell Row 4×6–10 | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Row |  |  |
| 3 | Face Pull 3×15–20 | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 4 | Straight-Arm Pulldown 3×12–15 | Dumbbell Pullover | 12–15 | 60s | close |  |  | sets move to Chest-Supported Dumbbell Row (+2 max) |
| 5 | Barbell Curl 3×8–12 | Bicep Curl | 8–12 | 60s | direct |  |  |  |
| 6 | Hammer Curl 2×10–15 | Hammer Curl | 10–15 | 60s | same |  |  |  |
| 7 | Hanging Knee Raise 3×10–15 | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Seated Cable Row 3×8–12 | Band Row | 10–15 | 90s | close | Dumbbell Row |  |  |
| +2 | Bicep Curl 2×12–15 | Incline Dumbbell Curl | 10–12 | 60s | close | Bicep Curl |  |  |
| +3 | Incline Treadmill Walk 1×10–15 min | Brisk Walk | 10–15 min | — | close |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: pull-up bar; dumbbells + bench; bands; dumbbells + flat bench; dumbbells; bands + door anchor.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 30 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 2 · Bicep Curl 2 | 30 |
| 30 | 30 | A | Dumbbell Row 5 · Rear Delt Fly 2 · Bicep Curl 2 | 26 |
| 45 | 47 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Band Pull-Apart 3 · Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 2 | 47 |
| 45 | 47 | A | Dumbbell Row 6 · Rear Delt Fly 3 · Bicep Curl 3 · Hammer Curl 2 | 37 |
| 60 | 53 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Band Pull-Apart 3 · Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 2 · Lying Leg Raise 3 | 53 |
| 60 | 53 | A | Dumbbell Row 6 · Rear Delt Fly 3 · Bicep Curl 3 · Hammer Curl 2 · Lying Leg Raise 3 | 43 |
| 90 | 87 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 5 · Band Pull-Apart 4 · Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 3 · Lying Leg Raise 3 · Band Row 3 · Incline Dumbbell Curl 2 · Brisk Walk 1 | 87 |
| 90 | 87 | A | Dumbbell Row 7 · Rear Delt Fly 4 · Bicep Curl 5 · Hammer Curl 3 · Lying Leg Raise 3 · Brisk Walk 1 | 70 |

### Legs A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10 | Dumbbell Squat | 10–15 | 180s | close |  | Goblet Squat 10–15 |  |
| 2 | Romanian Deadlift 3×8–12 | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 3 | Bulgarian Split Squat 3×8–10 | Bulgarian Split Squat | 8–12 | 120s | same | Walking Lunge |  |  |
| 4 | Leg Curl 3×10–15 | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2 max); if absent, skipped |
| 5 | Leg Extension 3×12–15 | Band Leg Extension | 12–20 | 60s | close |  |  | sets move to Dumbbell Squat (+2 max) |
| 6 | Standing Calf Raise 4×12–20 | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |
| 7 | Dead Bug 3×10–15 | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Hip Thrust 3×10–15 | Single-Leg Glute Bridge | 10–15 | 90s | close |  | Glute Bridge 12–20 |  |
| +2 | Seated Calf Raise 3×12–20 | Single-Leg Dumbbell Calf Raise | 10–15 | 60s | close |  | Standing Bodyweight Calf Raise 15–20 |  |
| +3 | Hanging Knee Raise 3×10–15 | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells; dumbbells + flat bench or dumbbells + step; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; pull-up bar.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 31 | C | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 2 · Bulgarian Split Squat 2 · Slider Leg Curl 2 · Dead Bug 2 | 31 |
| 30 | 31 | A | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 4 · Walking Lunge 2 · Dead Bug 2 | 32 |
| 45 | 46 | C | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 46 |
| 45 | 46 | A | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 47 |
| 60 | 58 | C | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 58 |
| 60 | 58 | A | Dumbbell Squat 6 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 59 |
| 90 | 83 | C | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Bulgarian Split Squat 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 3 | 83 |
| 90 | 83 | A | Dumbbell Squat 7 · Dumbbell Romanian Deadlift 6 · Walking Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 3 | 84 |

### Push B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Incline Bench Press 4×6–10 | Incline Dumbbell Press | 8–12 | 150s | direct | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 2 | Machine Shoulder Press 3×8–12 | Dumbbell Shoulder Press | 8–12 | 90s | direct |  |  |  |
| 3 | Pec Deck 3×10–15 | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Incline Dumbbell Press (+2 max) |
| 4 | Cable Lateral Raise 3×12–20 | Lateral Raise | 12–20 | 60s | close |  |  |  |
| 5 | Rope Pushdown 3×10–15 | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 6 | Overhead Cable Triceps Extension 2×10–15 | Overhead Tricep Extension | 10–15 | 60s | close |  |  |  |
| 7 | Cable Crunch 3×10–15 | Crunches | 12–20 | 60s | close |  |  |  |
| +1 | Close-Grip Bench Press 3×8–12 | Bench Dip | 10–15 | 90s | related |  |  | skipped: No bench: the 90-minute triceps press is skipped; both triceps extensions keep the triceps work. |
| +2 | Incline Treadmill Walk 1×10–15 min | Brisk Walk | 10–15 min | — | close |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells + bench; dumbbells; dumbbells + flat bench; bands + door anchor; flat bench.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 31 | C | Incline Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Band Triceps Extension 2 | 31 |
| 30 | 31 | A | Dumbbell Floor Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Triceps Kickback 2 | 31 |
| 45 | 45 | C | Incline Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Dumbbell Fly 3 · Lateral Raise 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 | 45 |
| 45 | 45 | A | Dumbbell Floor Press 6 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 | 46 |
| 60 | 54 | C | Incline Dumbbell Press 5 · Dumbbell Shoulder Press 3 · Dumbbell Fly 3 · Lateral Raise 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 · Crunches 3 | 54 |
| 60 | 54 | A | Dumbbell Floor Press 7 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 · Crunches 3 | 55 |
| 90 | 83 | C | Incline Dumbbell Press 5 · Dumbbell Shoulder Press 3 · Dumbbell Fly 4 · Lateral Raise 4 · Band Triceps Extension 3 · Overhead Tricep Extension 3 · Crunches 3 · Bench Dip 3 · Brisk Walk 1 | 83 |
| 90 | 83 | A | Dumbbell Floor Press 7 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Triceps Kickback 3 · Overhead Tricep Extension 3 · Crunches 3 · Brisk Walk 1 | 76 |

### Pull B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Neutral-Grip Lat Pulldown 4×8–12 | Chin-Up | 6–10 | 120s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 | sets move to Chest-Supported Dumbbell Row (+2 max); if absent, Dumbbell Row |
| 2 | Chest-Supported Row 4×8–12 | Chest-Supported Dumbbell Row | 8–12 | 120s | direct | Dumbbell Row |  |  |
| 3 | Single-Arm Cable Row 3×10–12 | Dumbbell Row | 10–12 | 60s | close |  |  |  |
| 4 | Reverse Pec Deck 3×12–20 | Rear Delt Fly | 12–20 | 60s | close | Band Pull-Apart |  |  |
| 5 | Incline Dumbbell Curl 3×10–12 | Incline Dumbbell Curl | 10–12 | 60s | same | Bicep Curl |  |  |
| 6 | Cable Curl 2×12–15 | Band Bicep Curl | 12–15 | 60s | direct | Bicep Curl |  | sets move to Incline Dumbbell Curl (+2 max) |
| 7 | Hanging Leg Raise 3×8–12 | Hanging Knee Raise | 10–15 | 60s | close | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Dumbbell Row 3×8–12 | Band Row | 10–15 | 90s | close | Dumbbell Row |  |  |
| +2 | Incline Treadmill Walk 1×10–15 min | Brisk Walk | 10–15 min | — | close |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: pull-up bar; dumbbells + bench; dumbbells; bands; bands + door anchor.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 30 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 3 · Rear Delt Fly 2 · Incline Dumbbell Curl 2 | 30 |
| 30 | 30 | A | Dumbbell Row 5 · Rear Delt Fly 2 · Bicep Curl 2 | 26 |
| 45 | 47 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Row 3 · Rear Delt Fly 3 · Incline Dumbbell Curl 3 · Band Bicep Curl 2 | 47 |
| 45 | 47 | A | Dumbbell Row 5 · Rear Delt Fly 3 · Bicep Curl 5 | 30 |
| 60 | 53 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Row 3 · Rear Delt Fly 3 · Incline Dumbbell Curl 3 · Band Bicep Curl 2 · Lying Leg Raise 3 | 53 |
| 60 | 53 | A | Dumbbell Row 5 · Rear Delt Fly 3 · Bicep Curl 5 · Lying Leg Raise 3 | 36 |
| 90 | 83 | C | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 5 · Dumbbell Row 3 · Rear Delt Fly 4 · Incline Dumbbell Curl 3 · Band Bicep Curl 3 · Lying Leg Raise 3 · Band Row 3 · Brisk Walk 1 | 83 |
| 90 | 83 | A | Dumbbell Row 5 · Rear Delt Fly 4 · Bicep Curl 5 · Lying Leg Raise 3 · Brisk Walk 1 | 55 |

### Legs B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Hack Squat 4×8–12 | Goblet Squat | 10–15 | 150s | direct |  |  |  |
| 2 | Hip Thrust 4×8–12 | Single-Leg Glute Bridge | 10–15 | 120s | close |  | Glute Bridge 12–20 |  |
| 3 | Walking Lunge 3×10–12 | Walking Lunge | 10–12 | 90s | same |  |  |  |
| 4 | Seated Leg Curl 3×10–15 | Slider Leg Curl | 8–12 | 60s | close |  |  | skipped: No sliders (or a towel on a smooth floor): the hamstring curl is skipped in this session. |
| 5 | Leg Extension 3×12–15 | Band Leg Extension | 12–20 | 60s | close |  |  | sets move to Goblet Squat (+2 max) |
| 6 | Seated Calf Raise 4×12–20 | Single-Leg Dumbbell Calf Raise | 10–15 | 60s | close |  | Standing Bodyweight Calf Raise 15–20 |  |
| 7 | Hanging Knee Raise 3×10–15 | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Leg Press 3×10–15 | Dumbbell Squat | 10–15 | 120s | close |  |  |  |
| +2 | Dead Bug 3×10–15 | Dead Bug | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths (the length plan). Written equipment: dumbbells; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; pull-up bar.

| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |
|---|---|---|---|---|
| 30 | 32 | C | Goblet Squat 3 · Single-Leg Glute Bridge 4 · Walking Lunge 2 · Slider Leg Curl 2 | 32 |
| 30 | 32 | A | Goblet Squat 3 · Single-Leg Glute Bridge 4 · Walking Lunge 2 | 28 |
| 45 | 46 | C | Goblet Squat 4 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Slider Leg Curl 2 · Band Leg Extension 2 · Single-Leg Dumbbell Calf Raise 2 | 46 |
| 45 | 46 | A | Goblet Squat 6 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Single-Leg Dumbbell Calf Raise 2 | 45 |
| 60 | 59 | C | Goblet Squat 4 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 | 59 |
| 60 | 59 | A | Goblet Squat 6 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 | 55 |
| 90 | 83 | C | Goblet Squat 5 · Single-Leg Glute Bridge 5 · Walking Lunge 4 · Slider Leg Curl 4 · Band Leg Extension 3 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Dumbbell Squat 3 · Dead Bug 3 | 83 |
| 90 | 83 | A | Goblet Squat 7 · Single-Leg Glute Bridge 5 · Walking Lunge 4 · Single-Leg Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Dumbbell Squat 3 · Dead Bug 3 | 77 |

## 5. Weekly volume

Effective = direct + 0.5 × indirect. ⚑ = below 80% of the gym week (a review trigger, not a failure).
Intermediate, full volume, 60 minutes:

**2 days × 60 min** (full_a, full_b) — direct / indirect / effective sets per week

| Muscle | Gym | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|
| Chest | 4 / 0 / 4 | 4 / 0 / 4 | 4 / 0 / 4 | 4 / 0 / 4 | 4 / 0 / 4 |
| Back | 10 / 0 / 10 | 10 / 0 / 10 | 10 / 0 / 10 | 9 / 0 / 9 | 9 / 0 / 9 |
| Shoulders | 6 / 0 / 6 | 6 / 0 / 6 | 6 / 0 / 6 | 6 / 0 / 6 | 6 / 0 / 6 |
| Biceps | 3 / 10 / 8 | 3 / 10 / 8 | 3 / 10 / 8 | 3 / 9 / 7.5 | 3 / 9 / 7.5 |
| Triceps | 3 / 7 / 6.5 | 3 / 7 / 6.5 | 3 / 7 / 6.5 | 3 / 7 / 6.5 | 3 / 7 / 6.5 |
| Quads | 7 / 0 / 7 | 7 / 0 / 7 | 7 / 0 / 7 | 7 / 0 / 7 | 7 / 0 / 7 |
| Hamstrings | 6 / 0 / 6 | 6 / 0 / 6 | 6 / 0 / 6 | 6 / 0 / 6 | 6 / 0 / 6 |
| Glutes | 0 / 13 / 6.5 | 0 / 13 / 6.5 | 0 / 13 / 6.5 | 0 / 13 / 6.5 | 0 / 13 / 6.5 |
| Calves | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Core | 3 / 0 / 3 | 3 / 0 / 3 | 3 / 0 / 3 | 3 / 0 / 3 | 3 / 0 / 3 |

**3 days × 60 min** (full_a, full_b, full_c) — direct / indirect / effective sets per week

| Muscle | Gym | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|
| Chest | 7 / 0 / 7 | 7 / 0 / 7 | 7 / 0 / 7 | 7 / 0 / 7 | 7 / 0 / 7 |
| Back | 16 / 3 / 17.5 | 16 / 3 / 17.5 | 16 / 3 / 17.5 | 14 / 3 / 15.5 | 14 / 3 / 15.5 |
| Shoulders | 9 / 0 / 9 | 9 / 0 / 9 | 9 / 0 / 9 | 9 / 0 / 9 | 9 / 0 / 9 |
| Biceps | 3 / 16 / 11 | 3 / 16 / 11 | 3 / 16 / 11 | 3 / 14 / 10 | 3 / 14 / 10 |
| Triceps | 3 / 10 / 8 | 3 / 10 / 8 | 3 / 10 / 8 | 3 / 10 / 8 | 3 / 10 / 8 |
| Quads | 10 / 0 / 10 | 10 / 0 / 10 | 10 / 0 / 10 | 10 / 0 / 10 | 10 / 0 / 10 |
| Hamstrings | 12 / 0 / 12 | 12 / 0 / 12 | 12 / 0 / 12 | 11 / 0 / 11 | 11 / 0 / 11 |
| Glutes | 0 / 19 / 9.5 | 0 / 22 / 11 | 0 / 22 / 11 | 0 / 21 / 10.5 | 0 / 21 / 10.5 |
| Calves | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Core | 3 / 3 / 4.5 | 3 / 3 / 4.5 | 3 / 3 / 4.5 | 3 / 3 / 4.5 | 3 / 3 / 4.5 |

**4 days × 60 min** (upper_a, lower_a, upper_b, lower_b) — direct / indirect / effective sets per week

| Muscle | Gym | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|
| Chest | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 |
| Back | 14 / 3 / 15.5 | 14 / 3 / 15.5 | 14 / 3 / 15.5 | 12 / 3 / 13.5 | 12 / 3 / 13.5 |
| Shoulders | 9 / 0 / 9 | 9 / 0 / 9 | 9 / 0 / 9 | 9 / 0 / 9 | 9 / 0 / 9 |
| Biceps | 6 / 14 / 13 | 6 / 14 / 13 | 6 / 14 / 13 | 6 / 12 / 12 | 6 / 12 / 12 |
| Triceps | 6 / 11 / 11.5 | 6 / 11 / 11.5 | 6 / 11 / 11.5 | 6 / 11 / 11.5 | 6 / 11 / 11.5 |
| Quads | 17 / 0 / 17 | 17 / 0 / 17 | 17 / 0 / 17 | 15 / 0 / 15 | 15 / 0 / 15 |
| Hamstrings | 13 / 0 / 13 | 13 / 3 / 14.5 | 13 / 3 / 14.5 | 11 / 3 / 12.5 | 11 / 3 / 12.5 |
| Glutes | 3 / 21 / 13.5 | 3 / 27 / 16.5 | 3 / 27 / 16.5 | 3 / 26 / 16 | 3 / 26 / 16 |
| Calves | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 |
| Core | 9 / 0 / 9 | 9 / 3 / 10.5 | 9 / 3 / 10.5 | 9 / 3 / 10.5 | 9 / 3 / 10.5 |

**5 days × 60 min** (push_a, pull_a, legs_a, upper_b, lower_b) — direct / indirect / effective sets per week

| Muscle | Gym | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|
| Chest | 11 / 0 / 11 | 11 / 3 / 12.5 | 11 / 3 / 12.5 | 11 / 3 / 12.5 | 10 / 0 / 10 |
| Back | 18 / 3 / 19.5 | 18 / 3 / 19.5 | 18 / 3 / 19.5 | 15 / 3 / 16.5 | 12 / 3 / 13.5 ⚑ |
| Shoulders | 12 / 0 / 12 | 12 / 0 / 12 | 12 / 0 / 12 | 12 / 0 / 12 | 12 / 0 / 12 |
| Biceps | 8 / 15 / 15.5 | 8 / 15 / 15.5 | 8 / 15 / 15.5 | 8 / 12 / 14 | 8 / 12 / 14 |
| Triceps | 8 / 11 / 13.5 | 8 / 11 / 13.5 | 8 / 11 / 13.5 | 8 / 11 / 13.5 | 8 / 13 / 14.5 |
| Quads | 17 / 0 / 17 | 17 / 0 / 17 | 17 / 0 / 17 | 16 / 0 / 16 | 16 / 0 / 16 |
| Hamstrings | 12 / 0 / 12 | 12 / 3 / 13.5 | 12 / 3 / 13.5 | 10 / 3 / 11.5 | 10 / 3 / 11.5 |
| Glutes | 3 / 20 / 13 | 3 / 26 / 16 | 3 / 26 / 16 | 3 / 26 / 16 | 3 / 26 / 16 |
| Calves | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 |
| Core | 15 / 0 / 15 | 15 / 3 / 16.5 | 15 / 3 / 16.5 | 15 / 3 / 16.5 | 15 / 3 / 16.5 |

**6 days × 60 min** (push_a, pull_a, legs_a, push_b, pull_b, legs_b) — direct / indirect / effective sets per week

| Muscle | Gym | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|
| Chest | 15 / 0 / 15 | 15 / 3 / 16.5 | 15 / 3 / 16.5 | 15 / 3 / 16.5 | 13 / 0 / 13 |
| Back | 22 / 6 / 25 | 22 / 6 / 25 | 22 / 6 / 25 | 18 / 6 / 21 | 11 / 6 / 14 ⚑ |
| Shoulders | 18 / 0 / 18 | 18 / 0 / 18 | 18 / 0 / 18 | 18 / 0 / 18 | 18 / 0 / 18 |
| Biceps | 10 / 19 / 19.5 | 10 / 19 / 19.5 | 10 / 19 / 19.5 | 10 / 15 / 17.5 | 10 / 11 / 15.5 ⚑ |
| Triceps | 10 / 15 / 17.5 | 10 / 15 / 17.5 | 10 / 15 / 17.5 | 10 / 15 / 17.5 | 10 / 19 / 19.5 |
| Quads | 20 / 0 / 20 | 20 / 0 / 20 | 20 / 0 / 20 | 18 / 0 / 18 | 18 / 0 / 18 |
| Hamstrings | 9 / 0 / 9 | 9 / 4 / 11 | 9 / 4 / 11 | 5 / 4 / 7 ⚑ | 5 / 4 / 7 ⚑ |
| Glutes | 4 / 17 / 12.5 | 4 / 23 / 15.5 | 4 / 23 / 15.5 | 4 / 23 / 15.5 | 4 / 23 / 15.5 |
| Calves | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 | 8 / 0 / 8 |
| Core | 18 / 0 / 18 | 18 / 4 / 20 | 18 / 4 / 20 | 18 / 4 / 20 | 18 / 4 / 20 |

## 6. Review triggers, explained

| Trigger | Weeks | Lowest share | Day × length cells | Combinations |
|---|---|---|---|---|
| coverage vertical_pull | 960 | — | 2×30, 2×45, 2×60, 2×90, 3×30, 3×45, 3×60, 3×90, 4×30, 4×45, 4×60, 4×90, 5×30, 5×45, 5×60, 5×90, 6×30, 6×45, 6×60, 6×90 | 24 |
| volume Back | 240 | 47% | 4×90, 5×45, 5×60, 5×90, 6×30, 6×45, 6×60, 6×90 | 36 |
| volume Hamstrings | 192 | 50% | 3×30, 3×45, 6×60 | 32 |
| volume Chest | 128 | 79% | 6×45, 6×90 | 32 |
| volume Biceps | 72 | 69% | 6×45, 6×60, 6×90 | 12 |
| coverage isolation | 64 | — | 3×30 | 32 |

- **coverage vertical_pull.** No pull-up bar and no bands with a door anchor: nothing in the catalog pulls from overhead with dumbbells alone. The pulldown/chin-up sets move to the session's row (+2 max) or become a Dumbbell Row, so back work stays, but the vertical pattern is missing. Fix options: recommend a doorway pull-up bar or a band + door anchor during equipment setup (Phase 6), or accept.
- **volume Back.** Neither a bench (chest-supported row, pullover) nor bands with a door anchor (band rows): the only dumbbell-only back exercise is Dumbbell Row, so a session can't hold the gym's two or three different pulls, and the +2-set move cap stops one exercise from absorbing them all. Worst at 5–6 days with long sessions. A pull-up bar alone lifts this to 71%; a bench alone to 75%. Fix options: catalog additions (Dumbbell Bent-Over Row, Renegade Row, floor Dumbbell Pullover), or accept with an equipment recommendation.
- **volume Hamstrings.** No sliders (or a towel on a smooth floor): the leg curl is skipped when the session has no Romanian deadlift to take its sets: Full C at 30–45 min, and Legs B at 60 min (it has no hinge until the 90-minute plan adds one). Hamstrings still get the Romanian deadlift on the other days. Fix options: a dumbbell hamstring-curl exercise in the catalog (e.g. Lying Dumbbell Leg Curl), or accept.
- **volume Chest.** No bench at 6 days: the fly has nothing to become (a push-up is not a fly), so its sets move onto a press (+2 max) and the week ends just under 80% (79%). Accept, or recommend a bench.
- **volume Biceps.** No bench and no pull-up bar at 6 days: the incline curl becomes a standing curl that is already in the session, so its sets move (+2 max), and chin-ups (indirect biceps) are missing. Accept, or recommend a bench / pull-up bar.
- **coverage isolation.** Same cause as the hamstrings trigger at 3 days × 30 min: the leg curl is the week's only isolation exercise. Accept, or the same catalog fix.

## 7. Equipment combinations

All 64 combinations (dumbbells plus any of the six optional items), intermediate and beginner, every
day count and length. "Triggers" counts weeks (of 40) with any review trigger.

| Combination | Hard checks | Triggers | Lowest volume share |
|---|---|---|---|
| dumbbells | 40/40 | 40 | Back 47% |
| dumbbells, bench | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bands | 40/40 | 40 | Back 47% |
| dumbbells, bench, bands | 40/40 | 40 | Hamstrings 50% |
| dumbbells, door anchor | 40/40 | 40 | Back 47% |
| dumbbells, bench, door anchor | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bands, door anchor | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, bands, door anchor | 40/40 | 6 | Hamstrings 50% |
| dumbbells, pull-up bar | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, pull-up bar | 40/40 | 6 | Hamstrings 50% |
| dumbbells, bands, pull-up bar | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, bands, pull-up bar | 40/40 | 6 | Hamstrings 50% |
| dumbbells, door anchor, pull-up bar | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, door anchor, pull-up bar | 40/40 | 6 | Hamstrings 50% |
| dumbbells, bands, door anchor, pull-up bar | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, bands, door anchor, pull-up bar | 40/40 | 6 | Hamstrings 50% |
| dumbbells, sliders | 40/40 | 40 | Back 47% |
| dumbbells, bench, sliders | 40/40 | 40 | Back 75% |
| dumbbells, bands, sliders | 40/40 | 40 | Back 47% |
| dumbbells, bench, bands, sliders | 40/40 | 40 | Back 75% |
| dumbbells, door anchor, sliders | 40/40 | 40 | Back 47% |
| dumbbells, bench, door anchor, sliders | 40/40 | 40 | Back 75% |
| dumbbells, bands, door anchor, sliders | 40/40 | 4 | Chest 79% |
| dumbbells, bench, bands, door anchor, sliders | 40/40 | 0 | — |
| dumbbells, pull-up bar, sliders | 40/40 | 4 | Back 71% |
| dumbbells, bench, pull-up bar, sliders | 40/40 | 0 | — |
| dumbbells, bands, pull-up bar, sliders | 40/40 | 4 | Back 71% |
| dumbbells, bench, bands, pull-up bar, sliders | 40/40 | 0 | — |
| dumbbells, door anchor, pull-up bar, sliders | 40/40 | 4 | Back 71% |
| dumbbells, bench, door anchor, pull-up bar, sliders | 40/40 | 0 | — |
| dumbbells, bands, door anchor, pull-up bar, sliders | 40/40 | 4 | Chest 79% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders | 40/40 | 0 | — |
| dumbbells, step | 40/40 | 40 | Back 47% |
| dumbbells, bench, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bands, step | 40/40 | 40 | Back 47% |
| dumbbells, bench, bands, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, door anchor, step | 40/40 | 40 | Back 47% |
| dumbbells, bench, door anchor, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bands, door anchor, step | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, bands, door anchor, step | 40/40 | 6 | Hamstrings 50% |
| dumbbells, pull-up bar, step | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, pull-up bar, step | 40/40 | 6 | Hamstrings 50% |
| dumbbells, bands, pull-up bar, step | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, bands, pull-up bar, step | 40/40 | 6 | Hamstrings 50% |
| dumbbells, door anchor, pull-up bar, step | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, door anchor, pull-up bar, step | 40/40 | 6 | Hamstrings 50% |
| dumbbells, bands, door anchor, pull-up bar, step | 40/40 | 10 | Hamstrings 50% |
| dumbbells, bench, bands, door anchor, pull-up bar, step | 40/40 | 6 | Hamstrings 50% |
| dumbbells, sliders, step | 40/40 | 40 | Back 47% |
| dumbbells, bench, sliders, step | 40/40 | 40 | Back 75% |
| dumbbells, bands, sliders, step | 40/40 | 40 | Back 47% |
| dumbbells, bench, bands, sliders, step | 40/40 | 40 | Back 75% |
| dumbbells, door anchor, sliders, step | 40/40 | 40 | Back 47% |
| dumbbells, bench, door anchor, sliders, step | 40/40 | 40 | Back 75% |
| dumbbells, bands, door anchor, sliders, step | 40/40 | 4 | Chest 79% |
| dumbbells, bench, bands, door anchor, sliders, step | 40/40 | 0 | — |
| dumbbells, pull-up bar, sliders, step | 40/40 | 4 | Back 71% |
| dumbbells, bench, pull-up bar, sliders, step | 40/40 | 0 | — |
| dumbbells, bands, pull-up bar, sliders, step | 40/40 | 4 | Back 71% |
| dumbbells, bench, bands, pull-up bar, sliders, step | 40/40 | 0 | — |
| dumbbells, door anchor, pull-up bar, sliders, step | 40/40 | 4 | Back 71% |
| dumbbells, bench, door anchor, pull-up bar, sliders, step | 40/40 | 0 | — |
| dumbbells, bands, door anchor, pull-up bar, sliders, step | 40/40 | 4 | Chest 79% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders, step | 40/40 | 0 | — |

## 8. Gym → home replacements

| Gym → home | Suitability |
|---|---|
| Barbell Back Squat → Dumbbell Squat | close (same_family_with_differences) |
| Barbell Curl → Bicep Curl | direct (same_family) |
| Barbell Row → Chest-Supported Dumbbell Row | close (same_family_with_differences) |
| Bench Press → Dumbbell Press | close (same_family_with_differences) |
| Bicep Curl → Incline Dumbbell Curl | close (same_family_with_differences) |
| Cable Crunch → Crunches | close (same_family_with_differences) |
| Cable Curl → Band Bicep Curl | direct (same_family) |
| Cable Fly → Dumbbell Fly | direct (same_family) |
| Cable Lateral Raise → Lateral Raise | close (same_family_with_differences) |
| Chest-Supported Row → Chest-Supported Dumbbell Row | direct (same_family) |
| Close-Grip Bench Press → Bench Dip | related (reviewed_related) |
| Dumbbell Row → Band Row | close (same_family_with_differences) |
| Dumbbell Shoulder Press → Arnold Press | close (same_family_with_differences) |
| Face Pull → Band Pull-Apart | related (reviewed_related) |
| Hack Squat → Goblet Squat | direct (same_family) |
| Hanging Leg Raise → Hanging Knee Raise | close (same_family_with_differences) |
| Hip Thrust → Single-Leg Glute Bridge | close (same_family_with_differences) |
| Incline Bench Press → Incline Dumbbell Press | direct (same_family) |
| Incline Treadmill Walk → Brisk Walk | close (same_pattern_force_region) |
| Lat Pulldown → Chin-Up | close (same_pattern_force_region) |
| Leg Curl → Slider Leg Curl | close (same_family_with_differences) |
| Leg Extension → Band Leg Extension | close (same_family_with_differences) |
| Leg Press → Dumbbell Squat | close (same_pattern_force_region) |
| Leg Press → Goblet Squat | close (same_pattern_force_region) |
| Machine Shoulder Press → Dumbbell Shoulder Press | direct (same_family) |
| Neutral-Grip Lat Pulldown → Chin-Up | close (same_pattern_force_region) |
| Overhead Cable Triceps Extension → Overhead Tricep Extension | close (same_family_with_differences) |
| Overhead Press → Dumbbell Shoulder Press | close (same_family_with_differences) |
| Pec Deck → Dumbbell Fly | direct (same_family) |
| Reverse Pec Deck → Rear Delt Fly | close (same_family_with_differences) |
| Romanian Deadlift → Dumbbell Romanian Deadlift | close (same_family_with_differences) |
| Rope Pushdown → Band Triceps Extension | direct (same_family) |
| Seated Cable Row → Band Row | close (same_family_with_differences) |
| Seated Cable Row → Chest-Supported Dumbbell Row | close (same_family_with_differences) |
| Seated Calf Raise → Single-Leg Dumbbell Calf Raise | close (same_family_with_differences) |
| Seated Leg Curl → Slider Leg Curl | close (same_family_with_differences) |
| Single-Arm Cable Row → Dumbbell Row | close (same_family_with_differences) |
| Standing Calf Raise → Standing Dumbbell Calf Raise | direct (same_family) |
| Straight-Arm Pulldown → Dumbbell Pullover | close (reviewed_same_action) |
| Tricep Pushdown → Band Triceps Extension | direct (same_family) |

## 9. Still outstanding before Phase 5

- Owner decisions in §2.
- An end-to-end mobile workout and Swap UI test on a designated test account (from Phase 3).
- Personal-equipment filtering is required before Phase 6 exposes adaptive Programs.
