# Adaptive Programs — Phase 4 review package: Muscle Gain home workouts (DRAFT, revision 2)

> **Generated** by `node benchmarks/muscle-gain-home-report.js --write` from the draft in
> `benchmarks/muscle-gain-home.js`. Do not edit by hand; `muscle-gain-home.test.js` fails if this
> file differs from a fresh run. **Nothing here is published:** no page loads these workouts, no
> migration writes them, and no production Program is changed (roadmap 4.3.9H, plan §7).
> Revision 2 answers the owner review of 2026-12-04; the catalog proposal is
> `docs/adaptive-programs-catalog-proposal-2.md`.

## 1. Result

| Check | Result |
|---|---|
| Workouts | 13 (one per scheduled Muscle Gain session; legacy Push/Pull/Legs stay gym-only) |
| Matrix | 2560 weekly runs = 2 levels × 5 day counts × 4 lengths × 64 equipment combinations |
| Hard checks, full volume | 2560 / 2560 pass |
| Hard checks, beginner first-two-weeks ramp | 2560 / 2560 pass |
| Longest session over its length | 2 min (limit 2), detailed estimate |
| reviewSlots gate (§10.16) | 0 errors in all 13 workouts |
| Weeks with review triggers | 1954 / 2560; reference kit C: 4 / 40, fully equipped D: 0 / 40 |
| Adapted sessions where moved sets gave way to the length | 1792 of 6656 |
| Adapted sessions shortened by their own length plan | 3256 of 6656 |

**Hard checks** (any failure blocks): every exercise possible with the combination; the generated
schedule equals the approved split for the day count (written out independently, not read from the
generator); every exercise belongs to its session's workout; every session within its length (+2 min,
detailed estimate); no unresolved exercise; no exercise twice in a session; no exercise above 5 sets;
no ability-gated exercise (Chin-Up, Pull-Up, Dips, Pistol Squat, Hanging Knee Raise, Hanging Leg Raise) in a beginner week; no weight or
progression carried between exercises; every exercise known to the catalog.

**Review triggers** (owner review, never failures, never fixed by adding sets): effective volume below
80% of the gym; a movement pattern the gym trains that the home week lacks; a hard session (6+ direct
sets) bigger than the gym's or more hard back-to-back days; more than 10 direct sets for one muscle in
a session or 20 in a week where the gym has fewer.

## 2. What changed after the owner review (2026-12-04)

1. **Moved sets** give way first when a session runs long (approved); programmed sets are kept and any
   coverage loss is still reported.
2. **Close-Grip Bench Press** is no longer replaced by Bench Dip: the 90-minute add is skipped with a
   reason until Close-Grip Push-Up is approved (not in the catalog yet). Face Pull → Band Pull-Apart
   (approved) stays; Chin-Up → Dumbbell Row stays a last-resort restructure.
3. **Beginners are never given chin-ups** because they own a bar. Without bands, the slot's own options
   and fallback decide (a row). Assisted and Negative Chin-Up are in the catalog proposal.
4. **Consolidation limit:** moved sets never take one exercise past 5 sets (the most the gym programs for
   one exercise); past it the slot uses its alternative or is skipped and reported. Curl slots now list
   several curls, so a session gets a different second curl instead of more sets of the same one.
5. **Durations** use a detailed estimate (§3). Home rest is set for the home exercise (never longer than
   the gym). The length plan is now applied **after** equipment adaptation, so a slower substitute is
   accounted for by the session's own priorities instead of running over.
6. **Calves:** the Seated Calf Raise slot is a two-leg Standing Dumbbell Calf Raise (single-leg as the
   option and as the second calf add), so the calf work fits in shorter sessions.
7. **Validation:** independent split check, session identity, beginner ability check, per-exercise set
   limit, absolute excess checks, and the beginner-suitability list (§7). The gym baseline lock and the
   live gym estimate are unchanged.

## 3. Decisions for Effi

1. **Detailed duration estimate for home sessions** (§4). It counts reps, both sides of unilateral
   exercises and band setup; the live gym build keeps the original estimate. Approve for home. Whether
   the gym should switch too is a separate live change (it would shorten some gym sessions); not proposed here.
2. **Length plan applied after equipment adaptation** (`adaptSession`). Programmed priorities are the
   same as the gym build (same trim order; essentials never removed or below their floor; full rest).
   The alternative, flagging an over-length session, would break your chosen length.
3. **Home rest periods:** 60 s between rounds for unilateral exercises (each side rests while the other
   works); at most 120 s for dumbbell lifts at 8+ reps. Never longer than the gym.
4. **The 5-set limit per exercise** for moved sets.
5. **Review triggers** in §8: accept as explained or choose the listed fix. Most resolve with the
   catalog proposal (Dumbbell Bent-Over Row, Floor Dumbbell Pullover, a dumbbell hamstring exercise,
   Assisted/Negative Chin-Up).

## 4. Duration estimate

The live estimate (`WorkoutDuration.MODEL`) counts warm-up, a fixed 45 s per working set, rest and a
75 s changeover. It ignores rep ranges and both sides of unilateral exercises, which is why many home
sessions first showed the same minutes as the gym. The detailed estimate (`DETAILED`, opt-in per plan
with `durationModel: 'detailed'`) adds:

| Factor | Detailed estimate |
|---|---|
| Rep range | 10 s + 3.5 s × the range's midpoint per set (8–12 → 45 s, the same as the live estimate) |
| Both sides | `per_side` rows work each side in turn + 10 s switch; rest after both sides |
| Rest | as written, between sets |
| Transitions | 75 s changeover per exercise (as live) |
| Equipment setup | `setup_sec` per exercise: 30 s for anything anchored in a door |
| Timed sets | the prescribed top time, per side when unilateral |

Your length preference is kept: an adapted session must end within 2 min of the chosen length, and
a plan with `overToleranceSec: 0` (never longer than chosen) is honoured — tested. Each workout table
in §5 shows the gym minutes under both estimates beside the home minutes.

## 5. The 13 workouts beside the gym version

Kits: **D** fully equipped (dumbbells, bench, bands, door anchor, sliders, pull-up bar, step), **C** reference kit (dumbbells, bench, bands, door anchor, sliders), **B** dumbbells + bench, **A** dumbbells only.
Suitability is the gym exercise → home exercise class. Session tables show kits D and A.

### Full A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10, 150s | Dumbbell Squat | 10–15 | 120s | close |  | Goblet Squat 10–15 |  |
| 2 | Bench Press 4×5–10, 150s | Dumbbell Press | 8–12 | 120s | close | Dumbbell Floor Press |  |  |
| 3 | Barbell Row 4×6–10, 150s | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Row |  |  |
| 4 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 5 | Bicep Curl 3×10–15, 60s | Bicep Curl | 10–15 | 60s | same |  |  |  |
| 6 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 7 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Lat Pulldown 3×8–12, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Row |
| +2 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| +3 | Standing Calf Raise 3×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + flat bench; dumbbells + bench; bands + door anchor; pull-up bar.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 29 | D | Dumbbell Squat 3 · Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 | 28 |
| 30 | 31 / 29 | A | Dumbbell Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 3 | 29 |
| 45 | 46 / 44 | D | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 2 · Band Triceps Extension 2 | 46 |
| 45 | 46 / 44 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Romanian Deadlift 2 | 42 |
| 60 | 60 / 59 | D | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 3 · Bicep Curl 3 · Band Triceps Extension 3 | 57 |
| 60 | 60 / 59 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Romanian Deadlift 3 · Bicep Curl 3 · Triceps Kickback 3 | 61 |
| 90 | 87 / 88 | D | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 4 · Bicep Curl 3 · Band Triceps Extension 3 · Plank 3 · Chin-Up 3 · Lateral Raise 3 · Standing Dumbbell Calf Raise 3 | 86 |
| 90 | 87 / 88 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Romanian Deadlift 4 · Bicep Curl 3 · Triceps Kickback 3 · Plank 3 · Lateral Raise 3 · Standing Dumbbell Calf Raise 3 | 83 |

### Full B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bulgarian Split Squat 3×8–10, 120s | Bulgarian Split Squat (each side) | 8–12 | 60s | same | Walking Lunge |  |  |
| 2 | Overhead Press 3×6–10, 120s | Dumbbell Shoulder Press | 8–12 | 120s | close |  |  |  |
| 3 | Lat Pulldown 3×6–10, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Row |
| 4 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 5 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 6 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Barbell Row 3×6–10, 120s | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Row |  |  |
| +2 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +3 | Hammer Curl 3×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| +4 | Overhead Tricep Extension 3×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| +5 | Standing Calf Raise 3×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + flat bench or dumbbells + step; dumbbells; pull-up bar; dumbbells + bench.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 32 / 29 | D | Bulgarian Split Squat 2 · Dumbbell Shoulder Press 3 · Chin-Up 3 · Dead Bug 2 | 28 |
| 30 | 32 / 29 | A | Walking Lunge 2 · Dumbbell Shoulder Press 3 · Dumbbell Row 3 · Dead Bug 2 | 31 |
| 45 | 45 / 46 | D | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Chin-Up 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 | 47 |
| 45 | 45 / 46 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Row 3 · Dumbbell Romanian Deadlift 2 · Lateral Raise 2 · Dead Bug 3 | 45 |
| 60 | 54 / 56 | D | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Chin-Up 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 · Chest-Supported Dumbbell Row 3 | 55 |
| 60 | 54 / 56 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Row 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 · Dumbbell Floor Press 3 | 57 |
| 90 | 82 / 85 | D | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Chin-Up 3 · Dumbbell Romanian Deadlift 4 · Lateral Raise 3 · Dead Bug 3 · Chest-Supported Dumbbell Row 3 · Incline Dumbbell Press 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Standing Dumbbell Calf Raise 3 | 83 |
| 90 | 82 / 85 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Row 3 · Dumbbell Romanian Deadlift 4 · Lateral Raise 4 · Dead Bug 3 · Dumbbell Floor Press 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Standing Dumbbell Calf Raise 3 | 81 |

### Full C

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Leg Press 3×8–12, 120s | Goblet Squat | 10–15 | 120s | close |  |  |  |
| 2 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 3 | Seated Cable Row 3×8–12, 90s | Chest-Supported Dumbbell Row | 8–12 | 90s | close | Dumbbell Row |  |  |
| 4 | Face Pull 3×15–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 5 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 6 | Farmer Carry 3×30–40 s, 60s | Farmer Carry | 30–40 s | 60s | same |  |  |  |
| +1 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| +2 | Lat Pulldown 3×8–12, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Row |
| +3 | Bicep Curl 3×10–15, 60s | Bicep Curl | 10–15 | 60s | same |  |  |  |
| +4 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| +5 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + bench; bands; sliders; pull-up bar; bands + door anchor.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 29 / 30 | D | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Slider Leg Curl 2 | 30 |
| 30 | 29 / 30 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 3 | 28 |
| 45 | 43 / 45 | D | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 | 45 |
| 45 | 43 / 45 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 3 · Rear Delt Fly 3 · Farmer Carry 3 | 40 |
| 60 | 57 / 52 | D | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 | 52 |
| 60 | 57 / 52 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Row 3 · Rear Delt Fly 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 · Bicep Curl 3 | 54 |
| 90 | 77 / 81 | D | Goblet Squat 4 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 · Chin-Up 3 · Bicep Curl 3 · Band Triceps Extension 3 · Lateral Raise 3 | 81 |
| 90 | 77 / 81 | A | Goblet Squat 4 · Dumbbell Floor Press 3 · Dumbbell Row 3 · Rear Delt Fly 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 · Bicep Curl 3 · Triceps Kickback 3 · Lateral Raise 3 | 74 |

### Upper A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bench Press 4×6–10, 150s | Dumbbell Press | 8–12 | 120s | close | Dumbbell Floor Press |  |  |
| 2 | Barbell Row 4×6–10, 150s | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Row |  |  |
| 3 | Dumbbell Shoulder Press 3×8–12, 90s | Dumbbell Shoulder Press | 8–12 | 90s | same |  |  |  |
| 4 | Lat Pulldown 3×8–12, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Row |
| 5 | Face Pull 3×12–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 6 | Bicep Curl 3×10–15, 60s | Bicep Curl | 10–15 | 60s | same |  |  |  |
| 7 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 8 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +2 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| +3 | Hammer Curl 2×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| +4 | Overhead Tricep Extension 2×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + flat bench; dumbbells + bench; dumbbells; pull-up bar; bands; bands + door anchor.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 30 | D | Dumbbell Press 3 · Chest-Supported Dumbbell Row 4 · Dumbbell Shoulder Press 2 · Chin-Up 2 | 31 |
| 30 | 31 / 30 | A | Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Shoulder Press 2 | 30 |
| 45 | 46 / 45 | D | Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Shoulder Press 2 · Chin-Up 3 · Bicep Curl 2 · Band Triceps Extension 2 | 45 |
| 45 | 46 / 45 | A | Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Shoulder Press 3 · Bicep Curl 2 · Triceps Kickback 3 | 47 |
| 60 | 60 / 61 | D | Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Shoulder Press 3 · Chin-Up 3 · Band Pull-Apart 3 · Bicep Curl 3 · Band Triceps Extension 3 | 59 |
| 60 | 60 / 61 | A | Dumbbell Floor Press 4 · Dumbbell Row 4 · Dumbbell Shoulder Press 3 · Rear Delt Fly 3 · Bicep Curl 3 · Triceps Kickback 3 | 56 |
| 90 | 86 / 88 | D | Dumbbell Press 5 · Chest-Supported Dumbbell Row 5 · Dumbbell Shoulder Press 3 · Chin-Up 3 · Band Pull-Apart 3 · Bicep Curl 3 · Band Triceps Extension 3 · Plank 3 · Incline Dumbbell Press 3 · Lateral Raise 3 | 85 |
| 90 | 86 / 88 | A | Dumbbell Floor Press 5 · Dumbbell Row 5 · Dumbbell Shoulder Press 3 · Rear Delt Fly 3 · Bicep Curl 3 · Triceps Kickback 3 · Plank 3 · Push-Up 3 · Lateral Raise 3 | 82 |

### Lower A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10, 180s | Dumbbell Squat | 10–15 | 120s | close |  | Goblet Squat 10–15 |  |
| 2 | Romanian Deadlift 4×6–10, 120s | Dumbbell Romanian Deadlift | 8–12 | 120s | close |  |  |  |
| 3 | Reverse Lunge 3×8–12, 90s | Reverse Lunge (each side) | 8–12 | 60s | same |  |  |  |
| 4 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 5 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Dumbbell Squat (+2, max 5 total) |
| 6 | Standing Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |
| 7 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Hip Thrust 3×10–15, 90s | Single-Leg Glute Bridge (each side) | 10–15 | 60s | close |  | Glute Bridge 12–20 |  |
| +2 | Seated Calf Raise 3×12–20, 60s | Single-Leg Dumbbell Calf Raise (each side) | 10–15 | 60s | close |  |  |  |
| +3 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; pull-up bar.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 29 | D | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Slider Leg Curl 2 · Dead Bug 2 | 28 |
| 30 | 30 / 29 | A | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Reverse Lunge 2 · Dead Bug 2 | 30 |
| 45 | 47 / 46 | D | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 2 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 47 |
| 45 | 47 / 46 | A | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 46 |
| 60 | 61 / 61 | D | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Slider Leg Curl 3 · Band Leg Extension 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 60 |
| 60 | 61 / 61 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 5 · Reverse Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 57 |
| 90 | 85 / 85 | D | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Slider Leg Curl 4 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 | 82 |
| 90 | 85 / 85 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 5 · Reverse Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 3 | 82 |

### Upper B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Incline Dumbbell Press 4×6–10, 150s | Incline Dumbbell Press | 8–12 | 120s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 2 | Seated Cable Row 4×8–12, 90s | Chest-Supported Dumbbell Row | 8–12 | 90s | close | Dumbbell Row |  |  |
| 3 | Lat Pulldown 3×6–10, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Row |
| 4 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 5 | Hammer Curl 3×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| 6 | Overhead Tricep Extension 3×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| 7 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Cable Fly 3×12–15, 60s | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Incline Dumbbell Press (+2, max 5 total) |
| +2 | Face Pull 3×15–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| +3 | Straight-Arm Pulldown 2×12–15, 60s | Dumbbell Pullover | 12–15 | 60s | close |  |  | sets move to Chest-Supported Dumbbell Row (+2, max 5 total) |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + bench; pull-up bar; dumbbells; dumbbells + flat bench; bands.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 30 | D | Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 4 · Chin-Up 2 · Lateral Raise 2 | 30 |
| 30 | 30 / 30 | A | Dumbbell Floor Press 4 · Dumbbell Row 4 · Lateral Raise 2 | 31 |
| 45 | 46 / 47 | D | Incline Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Chin-Up 3 · Lateral Raise 3 · Hammer Curl 2 · Overhead Tricep Extension 2 | 46 |
| 45 | 46 / 47 | A | Dumbbell Floor Press 4 · Dumbbell Row 4 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 | 46 |
| 60 | 57 / 58 | D | Incline Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Chin-Up 3 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 | 57 |
| 60 | 57 / 58 | A | Dumbbell Floor Press 4 · Dumbbell Row 5 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 | 56 |
| 90 | 80 / 83 | D | Incline Dumbbell Press 5 · Chest-Supported Dumbbell Row 4 · Chin-Up 4 · Lateral Raise 4 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 · Dumbbell Fly 3 · Band Pull-Apart 3 · Dumbbell Pullover 2 | 82 |
| 90 | 80 / 83 | A | Dumbbell Floor Press 5 · Dumbbell Row 5 · Lateral Raise 4 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 · Rear Delt Fly 3 | 68 |

### Lower B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Leg Press 4×6–10, 120s | Goblet Squat | 10–15 | 120s | close |  |  |  |
| 2 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 3 | Bulgarian Split Squat 3×8–10, 120s | Bulgarian Split Squat (each side) | 8–12 | 60s | same | Walking Lunge |  |  |
| 4 | Hip Thrust 3×10–15, 90s | Single-Leg Glute Bridge (each side) | 10–15 | 60s | close |  | Glute Bridge 12–20 |  |
| 5 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 6 | Seated Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | close | Single-Leg Dumbbell Calf Raise |  |  |
| 7 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Goblet Squat (+2, max 5 total) |
| +2 | Standing Calf Raise 2×12–20, 60s | Single-Leg Dumbbell Calf Raise (each side) | 10–15 | 60s | close |  |  |  |
| +3 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + flat bench or dumbbells + step; sliders; pull-up bar; bands + door anchor + flat bench or bands + door anchor + sturdy_chair.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 32 / 30 | D | Goblet Squat 3 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 2 · Single-Leg Glute Bridge 2 | 31 |
| 30 | 32 / 30 | A | Goblet Squat 3 · Dumbbell Romanian Deadlift 3 · Walking Lunge 2 · Single-Leg Glute Bridge 2 | 31 |
| 45 | 46 / 45 | D | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Single-Leg Glute Bridge 2 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 | 46 |
| 45 | 46 / 45 | A | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Standing Dumbbell Calf Raise 2 | 46 |
| 60 | 56 / 61 | D | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Single-Leg Glute Bridge 3 · Slider Leg Curl 3 · Standing Dumbbell Calf Raise 4 · Hanging Knee Raise 3 | 62 |
| 60 | 56 / 61 | A | Goblet Squat 4 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 | 61 |
| 90 | 77 / 83 | D | Goblet Squat 5 · Dumbbell Romanian Deadlift 4 · Bulgarian Split Squat 3 · Single-Leg Glute Bridge 3 · Slider Leg Curl 3 · Standing Dumbbell Calf Raise 4 · Hanging Knee Raise 3 · Band Leg Extension 3 · Single-Leg Dumbbell Calf Raise 2 | 85 |
| 90 | 77 / 83 | A | Goblet Squat 5 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Single-Leg Dumbbell Calf Raise 2 · Dead Bug 3 | 77 |

### Push A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bench Press 4×5–10, 180s | Dumbbell Press | 8–12 | 120s | close | Dumbbell Floor Press |  |  |
| 2 | Overhead Press 3×6–10, 120s | Dumbbell Shoulder Press | 8–12 | 120s | close |  |  |  |
| 3 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 4 | Cable Fly 3×12–15, 60s | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Dumbbell Press (+2, max 5 total) |
| 5 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 6 | Overhead Tricep Extension 2×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| 7 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +2 | Dumbbell Shoulder Press 2×8–12, 90s | Arnold Press | 8–12 | 90s | close |  |  |  |
| +3 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + flat bench; dumbbells; bands + door anchor; dumbbells + bench.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 30 | D | Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Band Triceps Extension 2 | 32 |
| 30 | 30 / 30 | A | Dumbbell Floor Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Triceps Kickback 2 | 31 |
| 45 | 47 / 44 | D | Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 | 47 |
| 45 | 47 / 44 | A | Dumbbell Floor Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 | 43 |
| 60 | 54 / 56 | D | Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 · Plank 3 | 54 |
| 60 | 54 / 56 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 · Plank 3 | 53 |
| 90 | 90 / 91 | D | Dumbbell Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 3 · Plank 3 · Incline Dumbbell Press 3 · Arnold Press 2 · Brisk Walk 1 | 89 |
| 90 | 90 / 91 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Triceps Kickback 3 · Overhead Tricep Extension 3 · Plank 3 · Push-Up 3 · Arnold Press 2 · Brisk Walk 1 | 86 |

### Pull A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Lat Pulldown 4×5–10, 120s | Chin-Up | 5–10 | 120s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Row |
| 2 | Barbell Row 4×6–10, 120s | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Row |  |  |
| 3 | Face Pull 3×15–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 4 | Straight-Arm Pulldown 3×12–15, 60s | Dumbbell Pullover | 12–15 | 60s | close |  |  | sets move to Chest-Supported Dumbbell Row (+2, max 5 total) |
| 5 | Barbell Curl 3×8–12, 60s | Bicep Curl | 8–12 | 60s | direct |  |  |  |
| 6 | Hammer Curl 2×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| 7 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Seated Cable Row 3×8–12, 90s | Band Row | 10–15 | 90s | close | Dumbbell Row |  |  |
| +2 | Bicep Curl 2×12–15, 60s | Incline Dumbbell Curl | 10–12 | 60s | close | Bicep Curl, Concentration Curl, Hammer Curl |  |  |
| +3 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: pull-up bar; dumbbells + bench; bands; dumbbells + flat bench; dumbbells; bands + door anchor.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 30 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 2 · Bicep Curl 2 | 31 |
| 30 | 30 / 30 | A | Dumbbell Row 4 · Rear Delt Fly 3 · Bicep Curl 3 | 28 |
| 45 | 47 / 44 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 4 · Band Pull-Apart 3 · Dumbbell Pullover 3 · Bicep Curl 3 | 44 |
| 45 | 47 / 44 | A | Dumbbell Row 5 · Rear Delt Fly 3 · Bicep Curl 3 · Hammer Curl 2 · Lying Leg Raise 3 | 42 |
| 60 | 53 / 55 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 4 · Band Pull-Apart 3 · Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 2 · Hanging Knee Raise 3 | 55 |
| 60 | 53 / 55 | A | Dumbbell Row 5 · Rear Delt Fly 4 · Bicep Curl 3 · Hammer Curl 3 · Lying Leg Raise 3 · Concentration Curl 2 | 53 |
| 90 | 87 / 89 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 5 · Band Pull-Apart 4 · Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 3 · Hanging Knee Raise 3 · Band Row 3 · Incline Dumbbell Curl 2 · Brisk Walk 1 | 91 |
| 90 | 87 / 89 | A | Dumbbell Row 5 · Rear Delt Fly 4 · Bicep Curl 3 · Hammer Curl 3 · Lying Leg Raise 3 · Concentration Curl 2 · Brisk Walk 1 | 70 |

### Legs A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10, 180s | Dumbbell Squat | 10–15 | 120s | close |  | Goblet Squat 10–15 |  |
| 2 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 3 | Bulgarian Split Squat 3×8–10, 120s | Bulgarian Split Squat (each side) | 8–12 | 60s | same | Walking Lunge |  |  |
| 4 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close |  |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 5 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Dumbbell Squat (+2, max 5 total) |
| 6 | Standing Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |
| 7 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Hip Thrust 3×10–15, 90s | Single-Leg Glute Bridge (each side) | 10–15 | 60s | close |  | Glute Bridge 12–20 |  |
| +2 | Seated Calf Raise 3×12–20, 60s | Single-Leg Dumbbell Calf Raise (each side) | 10–15 | 60s | close |  |  |  |
| +3 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + flat bench or dumbbells + step; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; pull-up bar.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 26 | D | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 2 · Bulgarian Split Squat 2 · Slider Leg Curl 2 · Dead Bug 2 | 31 |
| 30 | 31 / 26 | A | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Walking Lunge 2 · Dead Bug 3 | 31 |
| 45 | 46 / 46 | D | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 46 |
| 45 | 46 / 46 | A | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Walking Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 47 |
| 60 | 58 / 59 | D | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 59 |
| 60 | 58 / 59 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 55 |
| 90 | 83 / 83 | D | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Bulgarian Split Squat 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 | 88 |
| 90 | 83 / 83 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 5 · Walking Lunge 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 3 | 80 |

### Push B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Incline Bench Press 4×6–10, 150s | Incline Dumbbell Press | 8–12 | 120s | direct | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 2 | Machine Shoulder Press 3×8–12, 90s | Dumbbell Shoulder Press | 8–12 | 90s | direct |  |  |  |
| 3 | Pec Deck 3×10–15, 60s | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Incline Dumbbell Press (+2, max 5 total) |
| 4 | Cable Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | close |  |  |  |
| 5 | Rope Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | direct | Triceps Kickback |  |  |
| 6 | Overhead Cable Triceps Extension 2×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | close |  |  |  |
| 7 | Cable Crunch 3×10–15, 60s | Crunches | 12–20 | 60s | close |  |  |  |
| +1 | Close-Grip Bench Press 3×8–12 | *skipped* | | | | | | No close-grip press at home yet (Close-Grip Push-Up is proposed for the catalog); the session's two triceps extensions keep the triceps work. |
| +2 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + bench; dumbbells; dumbbells + flat bench; bands + door anchor.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 31 | D | Incline Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Band Triceps Extension 2 | 31 |
| 30 | 31 / 31 | A | Dumbbell Floor Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Triceps Kickback 2 | 30 |
| 45 | 45 / 46 | D | Incline Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Dumbbell Fly 3 · Lateral Raise 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 | 46 |
| 45 | 45 / 46 | A | Dumbbell Floor Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 | 42 |
| 60 | 54 / 57 | D | Incline Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Dumbbell Fly 3 · Lateral Raise 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 · Crunches 3 | 53 |
| 60 | 54 / 57 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 · Crunches 3 | 53 |
| 90 | 83 / 91 | D | Incline Dumbbell Press 5 · Dumbbell Shoulder Press 3 · Dumbbell Fly 4 · Lateral Raise 4 · Band Triceps Extension 3 · Overhead Tricep Extension 3 · Crunches 3 · Brisk Walk 1 | 79 |
| 90 | 83 / 91 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Triceps Kickback 3 · Overhead Tricep Extension 3 · Crunches 3 · Brisk Walk 1 | 74 |

### Pull B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Neutral-Grip Lat Pulldown 4×8–12, 120s | Chin-Up | 6–10 | 120s | close | Band Lat Pulldown | Band Lat Pulldown 10–15 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Row |
| 2 | Chest-Supported Row 4×8–12, 120s | Chest-Supported Dumbbell Row | 8–12 | 120s | direct | Dumbbell Row |  |  |
| 3 | Single-Arm Cable Row 3×10–12, 60s | Dumbbell Row (each side) | 10–12 | 60s | close |  |  |  |
| 4 | Reverse Pec Deck 3×12–20, 60s | Rear Delt Fly | 12–20 | 60s | close | Band Pull-Apart |  |  |
| 5 | Incline Dumbbell Curl 3×10–12, 60s | Incline Dumbbell Curl | 10–12 | 60s | same | Bicep Curl, Concentration Curl, Hammer Curl |  |  |
| 6 | Cable Curl 2×12–15, 60s | Band Bicep Curl | 12–15 | 60s | direct | Bicep Curl, Concentration Curl, Hammer Curl |  | sets move to Incline Dumbbell Curl (+2, max 5 total) |
| 7 | Hanging Leg Raise 3×8–12, 60s | Hanging Knee Raise | 10–15 | 60s | close | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Dumbbell Row 3×8–12, 90s | Band Row | 10–15 | 90s | close | Dumbbell Row |  |  |
| +2 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: pull-up bar; dumbbells + bench; dumbbells; bands; bands + door anchor.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 31 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 3 · Rear Delt Fly 2 · Incline Dumbbell Curl 2 | 31 |
| 30 | 30 / 31 | A | Dumbbell Row 3 · Rear Delt Fly 3 · Bicep Curl 3 · Concentration Curl 2 | 32 |
| 45 | 47 / 45 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Row 3 · Rear Delt Fly 3 · Incline Dumbbell Curl 3 | 47 |
| 45 | 47 / 45 | A | Dumbbell Row 5 · Rear Delt Fly 3 · Bicep Curl 3 · Concentration Curl 2 · Lying Leg Raise 3 | 45 |
| 60 | 53 / 58 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Row 3 · Rear Delt Fly 3 · Incline Dumbbell Curl 3 · Band Bicep Curl 2 · Hanging Knee Raise 3 | 58 |
| 60 | 53 / 58 | A | Dumbbell Row 5 · Rear Delt Fly 4 · Bicep Curl 3 · Concentration Curl 3 · Lying Leg Raise 3 · Brisk Walk 1 | 62 |
| 90 | 83 / 91 | D | Chin-Up 4 · Chest-Supported Dumbbell Row 5 · Dumbbell Row 3 · Rear Delt Fly 4 · Incline Dumbbell Curl 3 · Band Bicep Curl 3 · Hanging Knee Raise 3 · Band Row 3 · Brisk Walk 1 | 89 |
| 90 | 83 / 91 | A | Dumbbell Row 5 · Rear Delt Fly 4 · Bicep Curl 3 · Concentration Curl 3 · Lying Leg Raise 3 · Brisk Walk 1 | 68 |

### Legs B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Hack Squat 4×8–12, 150s | Goblet Squat | 10–15 | 120s | direct |  |  |  |
| 2 | Hip Thrust 4×8–12, 120s | Single-Leg Glute Bridge (each side) | 10–15 | 60s | close |  | Glute Bridge 12–20 |  |
| 3 | Walking Lunge 3×10–12, 90s | Walking Lunge (each side) | 10–12 | 60s | same |  |  |  |
| 4 | Seated Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close |  |  | skipped: No sliders (or a towel on a smooth floor): the hamstring curl is skipped in this session. |
| 5 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Goblet Squat (+2, max 5 total) |
| 6 | Seated Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | close | Single-Leg Dumbbell Calf Raise |  |  |
| 7 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Leg Press 3×10–15, 120s | Dumbbell Squat | 10–15 | 120s | close |  |  |  |
| +2 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; pull-up bar.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 32 / 31 | D | Goblet Squat 3 · Single-Leg Glute Bridge 3 · Walking Lunge 2 · Slider Leg Curl 2 | 32 |
| 30 | 32 / 31 | A | Goblet Squat 3 · Single-Leg Glute Bridge 4 · Walking Lunge 2 | 31 |
| 45 | 46 / 46 | D | Goblet Squat 4 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 | 46 |
| 45 | 46 / 46 | A | Goblet Squat 4 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Standing Dumbbell Calf Raise 4 | 46 |
| 60 | 59 / 59 | D | Goblet Squat 4 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 2 | 59 |
| 60 | 59 / 59 | A | Goblet Squat 5 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 | 56 |
| 90 | 83 / 85 | D | Goblet Squat 5 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Slider Leg Curl 4 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Hanging Knee Raise 3 · Dumbbell Squat 3 | 83 |
| 90 | 83 / 85 | A | Goblet Squat 5 · Single-Leg Glute Bridge 5 · Walking Lunge 4 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Dumbbell Squat 3 · Dead Bug 3 | 77 |

## 6. Weekly volume

**Set counts are estimated volume, not measured stimulus.** Direct sets count the exercise's primary
muscle; indirect sets its secondary muscles; effective = direct + 0.5 × indirect. They assume every set
is taken close to failure within its rep range. Actual stimulus also depends on effort and on load
relative to the person's strength — at home, limited dumbbell weight can make a set easier than its count
suggests (see the catalog proposal's personalization requirements). ⚑ = below 80% of the like-for-like
gym week (the gym built with the same detailed estimate). "Gym prescribed (live)" is what the gym
version prescribes today under the live estimate. Intermediate, full volume, 60 minutes:

**2 days × 60 min** (full_a, full_b). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 4 / 0 → 4 | 4 / 0 → 4 | 4 / 0 → 4 (100%) | 4 / 0 → 4 (100%) | 4 / 0 → 4 (100%) | 7 / 0 → 7 (175%) |
| Back | 10 / 0 → 10 | 10 / 0 → 10 | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) | 7 / 0 → 7 (70% ⚑) |
| Shoulders | 6 / 0 → 6 | 6 / 0 → 6 | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) |
| Biceps | 3 / 10 → 8 | 3 / 10 → 8 | 3 / 10 → 8 (100%) | 3 / 10 → 8 (100%) | 3 / 10 → 8 (100%) | 3 / 7 → 6.5 (81%) |
| Triceps | 3 / 7 → 6.5 | 3 / 7 → 6.5 | 3 / 7 → 6.5 (100%) | 3 / 7 → 6.5 (100%) | 3 / 7 → 6.5 (100%) | 3 / 10 → 8 (123%) |
| Quads | 7 / 0 → 7 | 7 / 0 → 7 | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) |
| Hamstrings | 6 / 0 → 6 | 6 / 0 → 6 | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) |
| Glutes | 0 / 13 → 6.5 | 0 / 13 → 6.5 | 0 / 13 → 6.5 (100%) | 0 / 13 → 6.5 (100%) | 0 / 13 → 6.5 (100%) | 0 / 13 → 6.5 (100%) |
| Calves | 0 / 0 → 0 | 0 / 0 → 0 | 0 / 0 → 0 (100%) | 0 / 0 → 0 (100%) | 0 / 0 → 0 (100%) | 0 / 0 → 0 (100%) |
| Core | 3 / 0 → 3 | 3 / 0 → 3 | 3 / 0 → 3 (100%) | 3 / 0 → 3 (100%) | 3 / 0 → 3 (100%) | 3 / 0 → 3 (100%) |

**3 days × 60 min** (full_a, full_b, full_c). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 7 / 0 → 7 | 7 / 0 → 7 | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 10 / 0 → 10 (143%) |
| Back | 16 / 3 → 17.5 | 13 / 3 → 14.5 | 13 / 3 → 14.5 (100%) | 13 / 3 → 14.5 (100%) | 16 / 3 → 17.5 (121%) | 10 / 3 → 11.5 (79% ⚑) |
| Shoulders | 9 / 0 → 9 | 9 / 0 → 9 | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) |
| Biceps | 3 / 16 → 11 | 3 / 13 → 9.5 | 3 / 13 → 9.5 (100%) | 3 / 13 → 9.5 (100%) | 3 / 16 → 11 (116%) | 6 / 10 → 11 (116%) |
| Triceps | 3 / 10 → 8 | 3 / 10 → 8 | 3 / 10 → 8 (100%) | 3 / 10 → 8 (100%) | 3 / 10 → 8 (100%) | 3 / 13 → 9.5 (119%) |
| Quads | 10 / 0 → 10 | 10 / 0 → 10 | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) |
| Hamstrings | 12 / 0 → 12 | 12 / 0 → 12 | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) | 9 / 0 → 9 (75% ⚑) | 9 / 0 → 9 (75% ⚑) |
| Glutes | 0 / 19 → 9.5 | 0 / 19 → 9.5 | 0 / 22 → 11 (116%) | 0 / 22 → 11 (116%) | 0 / 19 → 9.5 (100%) | 0 / 19 → 9.5 (100%) |
| Calves | 0 / 0 → 0 | 0 / 0 → 0 | 0 / 0 → 0 (100%) | 0 / 0 → 0 (100%) | 0 / 0 → 0 (100%) | 0 / 0 → 0 (100%) |
| Core | 3 / 3 → 4.5 | 3 / 3 → 4.5 | 3 / 3 → 4.5 (100%) | 3 / 3 → 4.5 (100%) | 3 / 3 → 4.5 (100%) | 3 / 3 → 4.5 (100%) |

**4 days × 60 min** (upper_a, lower_a, upper_b, lower_b). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 8 / 0 → 8 | 8 / 0 → 8 | 8 / 0 → 8 (100%) | 8 / 0 → 8 (100%) | 8 / 0 → 8 (100%) | 8 / 0 → 8 (100%) |
| Back | 14 / 3 → 15.5 | 14 / 3 → 15.5 | 14 / 3 → 15.5 (100%) | 14 / 3 → 15.5 (100%) | 9 / 3 → 10.5 (68% ⚑) | 9 / 3 → 10.5 (68% ⚑) |
| Shoulders | 9 / 0 → 9 | 9 / 0 → 9 | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) |
| Biceps | 6 / 14 → 13 | 6 / 14 → 13 | 6 / 14 → 13 (100%) | 6 / 14 → 13 (100%) | 6 / 9 → 10.5 (81%) | 6 / 9 → 10.5 (81%) |
| Triceps | 6 / 11 → 11.5 | 6 / 11 → 11.5 | 6 / 11 → 11.5 (100%) | 6 / 11 → 11.5 (100%) | 6 / 11 → 11.5 (100%) | 6 / 11 → 11.5 (100%) |
| Quads | 17 / 0 → 17 | 17 / 0 → 17 | 16 / 0 → 16 (94%) | 16 / 0 → 16 (94%) | 15 / 0 → 15 (88%) | 15 / 0 → 15 (88%) |
| Hamstrings | 13 / 0 → 13 | 13 / 0 → 13 | 13 / 3 → 14.5 (112%) | 13 / 3 → 14.5 (112%) | 10 / 3 → 11.5 (88%) | 10 / 3 → 11.5 (88%) |
| Glutes | 3 / 21 → 13.5 | 3 / 21 → 13.5 | 3 / 27 → 16.5 (122%) | 3 / 27 → 16.5 (122%) | 3 / 25 → 15.5 (115%) | 3 / 25 → 15.5 (115%) |
| Calves | 8 / 0 → 8 | 6 / 0 → 6 | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 8 / 0 → 8 (133%) | 8 / 0 → 8 (133%) |
| Core | 9 / 0 → 9 | 9 / 0 → 9 | 9 / 3 → 10.5 (117%) | 9 / 3 → 10.5 (117%) | 12 / 3 → 13.5 (150%) | 9 / 3 → 10.5 (117%) |

**5 days × 60 min** (push_a, pull_a, legs_a, upper_b, lower_b). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 11 / 0 → 11 | 11 / 0 → 11 | 11 / 3 → 12.5 (114%) | 11 / 3 → 12.5 (114%) | 11 / 3 → 12.5 (114%) | 9 / 0 → 9 (82%) |
| Back | 18 / 3 → 19.5 | 18 / 3 → 19.5 | 18 / 3 → 19.5 (100%) | 18 / 3 → 19.5 (100%) | 16 / 3 → 17.5 (90%) | 10 / 4 → 12 (62% ⚑) |
| Shoulders | 12 / 0 → 12 | 12 / 0 → 12 | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) | 13 / 0 → 13 (108%) |
| Biceps | 8 / 15 → 15.5 | 8 / 15 → 15.5 | 8 / 15 → 15.5 (100%) | 8 / 15 → 15.5 (100%) | 8 / 13 → 14.5 (94%) | 11 / 10 → 16 (103%) |
| Triceps | 8 / 11 → 13.5 | 8 / 11 → 13.5 | 8 / 11 → 13.5 (100%) | 8 / 11 → 13.5 (100%) | 8 / 11 → 13.5 (100%) | 8 / 12 → 14 (104%) |
| Quads | 17 / 0 → 17 | 17 / 0 → 17 | 17 / 0 → 17 (100%) | 17 / 0 → 17 (100%) | 15 / 0 → 15 (88%) | 15 / 0 → 15 (88%) |
| Hamstrings | 12 / 0 → 12 | 12 / 0 → 12 | 12 / 3 → 13.5 (113%) | 12 / 3 → 13.5 (113%) | 10 / 3 → 11.5 (96%) | 10 / 3 → 11.5 (96%) |
| Glutes | 3 / 20 → 13 | 3 / 20 → 13 | 3 / 26 → 16 (123%) | 3 / 26 → 16 (123%) | 3 / 25 → 15.5 (119%) | 3 / 25 → 15.5 (119%) |
| Calves | 8 / 0 → 8 | 6 / 0 → 6 | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 8 / 0 → 8 (133%) | 8 / 0 → 8 (133%) |
| Core | 15 / 0 → 15 | 15 / 0 → 15 | 15 / 3 → 16.5 (110%) | 15 / 3 → 16.5 (110%) | 15 / 3 → 16.5 (110%) | 15 / 3 → 16.5 (110%) |

**6 days × 60 min** (push_a, pull_a, legs_a, push_b, pull_b, legs_b). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 15 / 0 → 15 | 14 / 0 → 14 | 14 / 3 → 15.5 (111%) | 14 / 3 → 15.5 (111%) | 14 / 3 → 15.5 (111%) | 10 / 0 → 10 (71% ⚑) |
| Back | 22 / 6 → 25 | 22 / 6 → 25 | 22 / 6 → 25 (100%) | 22 / 6 → 25 (100%) | 19 / 6 → 22 (88%) | 10 / 8 → 14 (56% ⚑) |
| Shoulders | 18 / 0 → 18 | 18 / 0 → 18 | 18 / 0 → 18 (100%) | 18 / 0 → 18 (100%) | 18 / 0 → 18 (100%) | 20 / 0 → 20 (111%) |
| Biceps | 10 / 19 → 19.5 | 10 / 19 → 19.5 | 10 / 19 → 19.5 (100%) | 10 / 19 → 19.5 (100%) | 11 / 16 → 19 (97%) | 14 / 10 → 19 (97%) |
| Triceps | 10 / 15 → 17.5 | 10 / 14 → 17 | 10 / 14 → 17 (100%) | 10 / 14 → 17 (100%) | 10 / 14 → 17 (100%) | 10 / 16 → 18 (106%) |
| Quads | 20 / 0 → 20 | 20 / 0 → 20 | 20 / 0 → 20 (100%) | 20 / 0 → 20 (100%) | 16 / 0 → 16 (80%) | 16 / 0 → 16 (80%) |
| Hamstrings | 9 / 0 → 9 | 9 / 0 → 9 | 9 / 4 → 11 (122%) | 9 / 4 → 11 (122%) | 5 / 4 → 7 (78% ⚑) | 5 / 4 → 7 (78% ⚑) |
| Glutes | 4 / 17 → 12.5 | 4 / 17 → 12.5 | 4 / 23 → 15.5 (124%) | 4 / 23 → 15.5 (124%) | 4 / 21 → 14.5 (116%) | 4 / 21 → 14.5 (116%) |
| Calves | 8 / 0 → 8 | 6 / 0 → 6 | 4 / 0 → 4 (67% ⚑) | 4 / 0 → 4 (67% ⚑) | 8 / 0 → 8 (133%) | 8 / 0 → 8 (133%) |
| Core | 18 / 0 → 18 | 15 / 0 → 15 | 15 / 4 → 17 (113%) | 15 / 4 → 17 (113%) | 18 / 4 → 20 (133%) | 18 / 4 → 20 (133%) |

## 7. Beginner suitability

No beginner week contains an ability-gated exercise. Beginner options are direct or close
replacements (tested). These intermediate-rated exercises reach beginner weeks; all are load-scalable
(start with bodyweight or light dumbbells) except where noted:

| Exercise | Beginner sessions in the matrix |
|---|---|
| Dumbbell Row | 1876 |
| Bulgarian Split Squat | 1152 |
| Slider Leg Curl | 832 |
| Incline Dumbbell Press | 672 |
| Walking Lunge | 640 |
| Single-Leg Dumbbell Calf Raise | 320 |
| Arnold Press | 128 |

The first two weeks also use the starting-volume ramp (all 2,560 ramp weeks pass).

## 8. Review triggers, explained

| Trigger | Weeks | Lowest share | Day × length cells | Combinations |
|---|---|---|---|---|
| coverage vertical_pull | 1440 | — | 2×30, 2×45, 2×60, 2×90, 3×30, 3×45, 3×60, 3×90, 4×30, 4×45, 4×60, 4×90, 5×30, 5×45, 5×60, 5×90, 6×30, 6×45, 6×60, 6×90 | 48 |
| volume Back | 916 | 41% | 2×60, 2×90, 3×60, 3×90, 4×30, 4×45, 4×60, 4×90, 5×30, 5×45, 5×60, 5×90, 6×30, 6×45, 6×60, 6×90 | 56 |
| volume Hamstrings | 452 | 0% | 3×30, 3×45, 3×60, 3×90, 5×45, 6×45, 6×60, 6×90 | 32 |
| volume Chest | 304 | 57% | 5×45, 5×90, 6×45, 6×60, 6×90 | 32 |
| volume Biceps | 252 | 69% | 2×90, 3×90, 4×30, 4×90, 5×90, 6×90 | 48 |
| excess Core week_direct | 224 | — | 5×90, 6×90 | 56 |
| volume Quads | 224 | 73% | 4×90, 5×90 | 56 |
| recovery Shoulders session_sets | 136 | — | 2×90, 3×90, 6×60, 2×45, 3×45 | 48 |
| volume Calves | 128 | 50% | 2×90, 3×90, 4×90, 6×60 | 40 |
| recovery Biceps session_sets | 108 | — | 5×60, 6×60 | 48 |
| recovery Hamstrings session_sets | 64 | — | 4×45 | 32 |
| recovery Back back_to_back | 62 | — | 3×60 | 34 |
| coverage isolation | 32 | — | 3×30 | 16 |
| recovery Chest session_sets | 32 | — | 5×60, 6×60 | 8 |
| excess Back week_direct | 16 | — | 6×45 | 16 |
| recovery Quads session_sets | 12 | — | 6×45, 6×90 | 4 |
| volume Shoulders | 12 | 67% | 4×60 | 12 |
| excess Quads session_direct | 8 | — | 6×90 | 4 |
| excess Quads week_direct | 8 | — | 6×90 | 4 |

- **coverage vertical_pull.** No way to pull from overhead: no pull-up bar and no bands with a door anchor, or a beginner without bands (a beginner is never given chin-ups just because a bar is there). The pulldown/chin-up sets move to a row in the session (+2, at most 5 sets on one exercise) or become a Dumbbell Row (an approved last-resort restructure, not an equivalent). **Fix:** Assisted and Negative Chin-Up in the catalog proposal give beginners with a bar a real vertical pull; recommending a band + door anchor in equipment setup (Phase 6) covers the rest.
- **volume Back.** Neither a bench (chest-supported row, pullover) nor bands with a door anchor (band rows): Dumbbell Row is the only back exercise the catalog has for dumbbells alone, so a pull day can't hold the gym's three or four different pulls, and the 5-set limit stops one exercise absorbing them (the old draft put 7 sets on it). Lowest 41% at 6 days × 90 min, dumbbells only; with bands + anchor it stays at 75% or more. **Fix:** Dumbbell Bent-Over Row (proposal, owner-preferred) as a second dumbbell-only row, and Floor Dumbbell Pullover for the straight-arm slot.
- **volume Hamstrings.** No sliders (or towel): the leg curl has no home replacement, and where the session has no Romanian deadlift to take its sets (Full C, Legs B, and short lengths) hamstrings get nothing that day — 0 at 3 days × 30 min. **Fix:** Lying Dumbbell Leg Curl or Hamstring Walkout (proposal; the walkout is the safer recommendation).
- **volume Chest.** No bench at 5–6 days: the fly has nothing to become (a push-up is not a fly), and both push days use the same floor press, so the week reaches 57–79% of the gym's chest work. Absolute volume stays at 8+ effective sets a week, which is a reasonable minimum; the 80% figure is not chased with extra sets. **Fix if wanted:** a bench, or a Floor Dumbbell Fly (not in the proposal; can be added).
- **volume Biceps.** At 90 minutes the gym fills spare time with a third curl; at home, without a bench, the incline curl becomes a standing or concentration curl and, past the 5-set limit, nothing more is added. 69% or more of the gym, 19+ effective sets a week. Acceptable: weekly biceps volume stays high in absolute terms.
- **excess Core week_direct.** At 5–6 days × 90 min the shorter home rests leave room for the plan's core adds on every day: 21 direct sets a week against 18 in the gym. Core work is low-fatigue; acceptable. (Excess means above 20 direct sets a week and above the gym.)
- **volume Quads.** Dumbbells only, 4–5 days × 90 min: without bands the leg extension moves its sets onto the squat (+2, up to 5), and no further quad isolation exists. 73% or more, 16+ effective sets a week. Acceptable in absolute terms.
- **recovery Shoulders session_sets.** The home session completes more of the plan in the same time (shorter rests), so a full-body day holds a press plus a fourth lateral-raise set: 7 direct shoulder sets against 6. Within normal per-session volume; acceptable.
- **volume Calves.** At 60–90 min a two-leg and a single-leg calf raise compete for the last minutes of a lower day; the single-leg one (each leg in turn) takes twice as long and is the add that doesn't fit. 50–77%, at least 3 direct sets a week. Acceptable; a step adds range at no time cost.
- **recovery Biceps session_sets.** Dumbbells only at 60 min: with no row variety left, the plan's spare time goes to curls (8 direct sets against 5). Acceptable for a pull day; resolves with Dumbbell Bent-Over Row taking the row add instead.
- **recovery Hamstrings session_sets.** 4 days × 45 min with sliders: the slider curl keeps its sets while the gym trims the machine curl: 6 against 5. Acceptable.
- **recovery Back back_to_back.** 3 days × 60 min with a bench but no bar or bands: the chin-up becomes a Dumbbell Row on two consecutive full-body days, so back gets 6+ direct sets on back-to-back days. The approved last-resort restructure; resolves with Assisted/Negative Chin-Up for beginners and a band recommendation.
- **coverage isolation.** Same cause as the hamstrings trigger at 3 days × 30 min without sliders or a bench: the leg curl was the week's only isolation exercise.
- **recovery Chest session_sets.** No bench, 5–6 days × 60 min with bands: the band chest press and the floor press together give 8 direct chest sets against 7. Acceptable.
- **excess Back week_direct.** Intermediate, 6 days × 45 min with a bench and a bar: 22 direct back sets a week against 21 in the gym, because shorter home rests fit one more set. Within normal limits; acceptable.
- **recovery Quads session_sets.** 6 days, no sliders: as the quad excess above (9 against 7 at 45 min, 15 against 14 at 90). Same fix.
- **volume Shoulders.** Intermediate, 4 days × 60 min with a pull-up bar but no bench: the band pull-apart/rear-delt work is trimmed by the length plan. 67%. Acceptable.
- **excess Quads session_direct.** Beginner/intermediate, 6 days × 90 min with no sliders: the leg curl's sets can't move to a hamstring exercise and the plan adds quad work instead: 15 direct quad sets in one session against 14 in the gym. Borderline; would resolve with a dumbbell hamstring curl.
- **excess Quads week_direct.** Same cell as above: 26 direct quad sets a week against 25. Same fix.

## 9. Equipment combinations

All 64 combinations (dumbbells plus any of the six optional items), intermediate and beginner, every
day count and length. "Triggers" counts weeks (of 40) with any review trigger.

| Combination | Hard checks | Triggers | Lowest volume share |
|---|---|---|---|
| dumbbells | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bench | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bands | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bench, bands | 40/40 | 40 | Hamstrings 0% |
| dumbbells, door anchor | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bench, door anchor | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bands, door anchor | 40/40 | 22 | Hamstrings 0% |
| dumbbells, bench, bands, door anchor | 40/40 | 16 | Hamstrings 0% |
| dumbbells, pull-up bar | 40/40 | 32 | Hamstrings 0% |
| dumbbells, bench, pull-up bar | 40/40 | 32 | Hamstrings 0% |
| dumbbells, bands, pull-up bar | 40/40 | 32 | Hamstrings 0% |
| dumbbells, bench, bands, pull-up bar | 40/40 | 32 | Hamstrings 0% |
| dumbbells, door anchor, pull-up bar | 40/40 | 32 | Hamstrings 0% |
| dumbbells, bench, door anchor, pull-up bar | 40/40 | 32 | Hamstrings 0% |
| dumbbells, bands, door anchor, pull-up bar | 40/40 | 22 | Hamstrings 0% |
| dumbbells, bench, bands, door anchor, pull-up bar | 40/40 | 17 | Hamstrings 0% |
| dumbbells, sliders | 40/40 | 40 | Back 41% |
| dumbbells, bench, sliders | 40/40 | 40 | Calves 50% |
| dumbbells, bands, sliders | 40/40 | 40 | Back 41% |
| dumbbells, bench, bands, sliders | 40/40 | 40 | Calves 50% |
| dumbbells, door anchor, sliders | 40/40 | 40 | Back 41% |
| dumbbells, bench, door anchor, sliders | 40/40 | 40 | Calves 50% |
| dumbbells, bands, door anchor, sliders | 40/40 | 16 | Chest 57% |
| dumbbells, bench, bands, door anchor, sliders | 40/40 | 4 | Calves 67% |
| dumbbells, pull-up bar, sliders | 40/40 | 30 | Back 41% |
| dumbbells, bench, pull-up bar, sliders | 40/40 | 30 | Calves 50% |
| dumbbells, bands, pull-up bar, sliders | 40/40 | 30 | Back 41% |
| dumbbells, bench, bands, pull-up bar, sliders | 40/40 | 29 | Calves 50% |
| dumbbells, door anchor, pull-up bar, sliders | 40/40 | 30 | Back 41% |
| dumbbells, bench, door anchor, pull-up bar, sliders | 40/40 | 30 | Calves 50% |
| dumbbells, bands, door anchor, pull-up bar, sliders | 40/40 | 16 | Chest 57% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders | 40/40 | 7 | Calves 67% |
| dumbbells, step | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bench, step | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bands, step | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bench, bands, step | 40/40 | 40 | Hamstrings 0% |
| dumbbells, door anchor, step | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bench, door anchor, step | 40/40 | 40 | Hamstrings 0% |
| dumbbells, bands, door anchor, step | 40/40 | 22 | Hamstrings 0% |
| dumbbells, bench, bands, door anchor, step | 40/40 | 16 | Hamstrings 0% |
| dumbbells, pull-up bar, step | 40/40 | 33 | Hamstrings 0% |
| dumbbells, bench, pull-up bar, step | 40/40 | 32 | Hamstrings 0% |
| dumbbells, bands, pull-up bar, step | 40/40 | 33 | Hamstrings 0% |
| dumbbells, bench, bands, pull-up bar, step | 40/40 | 32 | Hamstrings 0% |
| dumbbells, door anchor, pull-up bar, step | 40/40 | 33 | Hamstrings 0% |
| dumbbells, bench, door anchor, pull-up bar, step | 40/40 | 32 | Hamstrings 0% |
| dumbbells, bands, door anchor, pull-up bar, step | 40/40 | 23 | Hamstrings 0% |
| dumbbells, bench, bands, door anchor, pull-up bar, step | 40/40 | 17 | Hamstrings 0% |
| dumbbells, sliders, step | 40/40 | 40 | Back 41% |
| dumbbells, bench, sliders, step | 40/40 | 40 | Calves 50% |
| dumbbells, bands, sliders, step | 40/40 | 40 | Back 41% |
| dumbbells, bench, bands, sliders, step | 40/40 | 40 | Calves 50% |
| dumbbells, door anchor, sliders, step | 40/40 | 40 | Back 41% |
| dumbbells, bench, door anchor, sliders, step | 40/40 | 40 | Calves 50% |
| dumbbells, bands, door anchor, sliders, step | 40/40 | 16 | Chest 57% |
| dumbbells, bench, bands, door anchor, sliders, step | 40/40 | 4 | Calves 67% |
| dumbbells, pull-up bar, sliders, step | 40/40 | 32 | Back 41% |
| dumbbells, bench, pull-up bar, sliders, step | 40/40 | 30 | Calves 50% |
| dumbbells, bands, pull-up bar, sliders, step | 40/40 | 32 | Back 41% |
| dumbbells, bench, bands, pull-up bar, sliders, step | 40/40 | 29 | Calves 50% |
| dumbbells, door anchor, pull-up bar, sliders, step | 40/40 | 32 | Back 41% |
| dumbbells, bench, door anchor, pull-up bar, sliders, step | 40/40 | 30 | Calves 50% |
| dumbbells, bands, door anchor, pull-up bar, sliders, step | 40/40 | 18 | Chest 57% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders, step | 40/40 | 7 | Calves 67% |

## 10. Gym → home replacements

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
| Close-Grip Bench Press → (skipped) | skipped: No close-grip press at home yet (Close-Grip Push-Up is proposed for the catalog); the session's two triceps extensions keep the triceps work. |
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
| Seated Calf Raise → Standing Dumbbell Calf Raise | close (same_family_with_differences) |
| Seated Leg Curl → Slider Leg Curl | close (same_family_with_differences) |
| Single-Arm Cable Row → Dumbbell Row | close (same_family_with_differences) |
| Standing Calf Raise → Single-Leg Dumbbell Calf Raise | close (same_family_with_differences) |
| Standing Calf Raise → Standing Dumbbell Calf Raise | direct (same_family) |
| Straight-Arm Pulldown → Dumbbell Pullover | close (reviewed_same_action) |
| Tricep Pushdown → Band Triceps Extension | direct (same_family) |

Restructures (a related substitute, listed apart): Chin-Up → Dumbbell Row, the last resort when there
is no bar, no bands and no row in the session.

## 11. Still outstanding before Phase 5

- Owner decisions in §3 and the catalog proposal.
- The end-to-end mobile workout and Swap test on a dedicated test account (instructions:
  `docs/test-account-mobile-e2e.md`).
- Personal-equipment filtering is required before Phase 6 exposes adaptive Programs.
