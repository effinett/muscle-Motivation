# All-Program exercise requirements survey (automated first pass)

> **Generated** by `node benchmarks/program-requirements-survey.js --write` from the Programs' current
> Routines (`benchmarks/program-exercises-2026-12-06.json`, read from production 2026-12-06) and the
> live 187-exercise catalog, using only the shared rules (`program-variants.js` equipment requirements,
> `exercise-core.js` suitability). **For trainer review; nothing is decided by it.** Owner direction
> (2026-12-06): finish the requirements early so the Gym Visual bulk order can be finalised without
> waiting for every adaptive Program to be built and without duplicate purchases.

## 1. How to read it

Setups: **C** reference home kit (dumbbells, adjustable bench, bands, door anchor, sliders) · **D** fully
equipped home (C + pull-up bar + step) · **A** dumbbells only · **BW** no equipment (the reviewed
equipment-free list). For each prescribed exercise that can't be done in a setup, the best stand-in
already in the catalog is classified **direct / close** (a genuine substitute), **related** (a
restructure the author must approve) or **none**. A **gap** is an exercise with no direct or close
stand-in in a setup the Program is expected to support (§4). Gaps are where catalog additions, and
so demo videos, may be needed; some are honest equipment limits with no home equivalent.

## 2. Summary by Program

| Program | Exercises | Setups expected | Not possible as written (per setup) | Gaps (no direct/close stand-in) |
|---|---|---|---|---|
| `advanced_fat_loss` | 22 | C, D | C 13 · D 10 · A 14 · BW 18 | 0 |
| `advanced_home_strength` | 37 | C, D, A | C 1 · D 1 · A 9 · BW 26 | 0 |
| `advanced_muscle` | 40 | C, D, A | C 35 · D 33 · A 38 · BW 40 | 7 |
| `bodyweight_fat_loss` | 20 | BW | C 0 · D 0 · A 0 · BW 0 | 0 |
| `bodyweight_foundations` | 32 | BW | C 0 · D 0 · A 0 · BW 0 | 0 |
| `fat_loss_blueprint` | 37 | C, D, A, BW | C 21 · D 20 · A 25 · BW 34 | 26 |
| `glute_builder` | 32 | C, D, A, BW | C 15 · D 15 · A 21 · BW 29 | 19 |
| `home_strength` | 21 | C, D, A | C 0 · D 0 · A 2 · BW 12 | 0 |
| `muscle_gain` | 47 | C, D, A | C 34 · D 32 · A 37 · BW 44 | 7 |
| `home_fat_loss` | — | C, D, A, BW (evaluate) | not authored yet (4.3.9-L) | requirements set at document level: `docs/home-fat-loss-exercise-requirements.md` |

## 3. Gap list — candidate catalog work (deduplicated across Programs)

Sorted by how many Programs need it. "Related now" lists what the catalog can already offer as a
restructure. Each row needs a trainer decision: add an exercise (catalog release 3 + a demo video),
accept the related restructure, or accept an honest equipment limit.

| Exercise as written | Pattern | Programs | Setups | Related now |
|---|---|---|---|---|
| Face Pull (Cable) | horizontal_pull | 4: advanced_muscle, fat_loss_blueprint, glute_builder, muscle_gain | A, BW | Rear Delt Fly |
| Lat Pulldown (Cable) | vertical_pull | 4: advanced_muscle, fat_loss_blueprint, glute_builder, muscle_gain | A, BW | Dumbbell Row, Dumbbell Bent-Over Row |
| Neutral-Grip Lat Pulldown (Cable) | vertical_pull | 3: fat_loss_blueprint, glute_builder, muscle_gain | A, BW | Dumbbell Row, Dumbbell Bent-Over Row |
| Seated Calf Raise (Machine) | isolation | 3: advanced_muscle, fat_loss_blueprint, muscle_gain | A, BW, C, D | Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise, Standing Dumbbell Calf Raise |
| Bicep Curl (Dumbbell) | isolation | 2: fat_loss_blueprint, glute_builder | BW | — |
| Dumbbell Row (Dumbbell) | horizontal_pull | 2: fat_loss_blueprint, glute_builder | BW | — |
| Hammer Curl (Dumbbell) | isolation | 2: fat_loss_blueprint, glute_builder | BW | — |
| Lateral Raise (Dumbbell) | isolation | 2: fat_loss_blueprint, glute_builder | BW | — |
| Leg Extension (Machine) | isolation | 2: advanced_muscle, muscle_gain | A | — |
| Overhead Tricep Extension (Dumbbell) | isolation | 2: fat_loss_blueprint, glute_builder | BW | — |
| Romanian Deadlift (Barbell) | hinge | 2: fat_loss_blueprint, glute_builder | BW | Bodyweight Good Morning |
| Seated Cable Row (Cable) | horizontal_pull | 2: fat_loss_blueprint, glute_builder | BW | — |
| Tricep Pushdown (Cable) | isolation | 2: fat_loss_blueprint, glute_builder | BW | — |
| Cable Kickback (Cable) | isolation | 1: glute_builder | A, BW, C, D | Bodyweight Donkey Kick |
| Cable Lateral Raise (Cable) | isolation | 1: fat_loss_blueprint | BW | — |
| Chest-Supported Dumbbell Row (Dumbbell) | horizontal_pull | 1: glute_builder | BW | — |
| Chest-Supported Row (Machine) | horizontal_pull | 1: fat_loss_blueprint | BW | — |
| Farmer Carry (Dumbbell) | carry | 1: fat_loss_blueprint | BW | — |
| Incline Dumbbell Curl (Dumbbell) | isolation | 1: fat_loss_blueprint | BW | — |
| Pec Deck (Machine) | isolation | 1: fat_loss_blueprint | BW | — |
| Pull-Up (Bodyweight) | vertical_pull | 1: advanced_muscle | A | Dumbbell Row, Dumbbell Bent-Over Row |
| Reverse Pec Deck (Machine) | isolation | 1: fat_loss_blueprint | BW | — |
| Rope Pushdown (Cable) | isolation | 1: fat_loss_blueprint | BW | — |
| Single-Arm Cable Row (Cable) | horizontal_pull | 1: fat_loss_blueprint | BW | — |

**24 distinct gap exercises** across 9 Programs. Muscle Gain's have authored
answers already (the reviewed Phase 4 options, fallbacks and approved restructures); they are listed so
the same answers can be reused by the other Programs.

### 3a. First-pass candidates (for the comprehensive catalog audit — not decisions)

| Gap | Proposal | Why |
|---|---|---|
| Face Pull (4 Programs, every home setup) | **Candidate:** band face pull (door anchor high) | Only related answers today (Rear Delt Fly, Band Pull-Apart); a band version keeps the movement for C and D |
| Cable Kickback (Glute Builder, every home setup) | **Candidates:** band glute kickback (ankle loop or anchor low); bodyweight donkey kick | No home answer at all today |
| Standing / Seated Hip Abduction (A, BW) | **Candidate:** side-lying hip abduction (bodyweight) | Abduction is central to Glute Builder; nothing equipment-free covers it |
| Cable Fly / Pec Deck (A) | **Candidate:** floor dumbbell fly | Dumbbell Fly needs a bench; the floor version suits dumbbells-only |
| Romanian Deadlift, Cable Pull-Through, Kettlebell Swing, Trap Bar Deadlift (BW) | **Candidates:** bodyweight good morning; bodyweight single-leg RDL | No equipment-free hinge; low load, so mainly for fat-loss and glute versions |
| Lat Pulldown, Chin-Up, Pull-Up (A, BW) | **Accept the limit**; reuse Muscle Gain's authored answer (rows) | No safe equipment-free vertical pull; door and towel rows are a safety risk |
| Rows, curls, raises, triceps work (BW) | **Accept the limit**; where it defeats the Program's purpose, recommend a more suitable Program instead | Equipment-free isolation for these muscles is weak. No equipment-free version is planned for the muscle, Advanced Fat Loss or Home Strength Programs |
| Leg Extension (A) | **Accept the limit** (Muscle Gain already restructures it) | A sissy squat is advanced and knee-demanding |

Owner direction 2026-12-06: all seven candidates go into the comprehensive catalog audit, which judges
movement quality, equipment needs, progression potential and overlap with what the catalog has, before
any is approved. Genuine equipment limits are accepted rather than covered by false substitutes. Approved
additions go to catalog release 3 and the Gym Visual list, so each is bought once.

## 4. Expected setups per Program (owner direction 2026-12-06)

| Program | Setups | Direction |
|---|---|---|
| `muscle_gain`, `advanced_muscle` | Gym; C, D; A where viable | Gym and equipped home, including dumbbells-only where it keeps the Program's purpose. No equipment-free version |
| `fat_loss_blueprint`, `glute_builder` | Gym; C, D, A, BW evaluated | Evaluate gym, home and equipment-free versions |
| `advanced_fat_loss` | Gym; C, D | Gym and equipped home |
| `home_strength`, `advanced_home_strength` | C, D, A | Equipped home, including dumbbells-only. Equipment-free versions are not forced |
| `home_fat_loss` | C, D, A, BW evaluated | Evaluate equipped and equipment-free (not authored yet) |
| `bodyweight_foundations`, `bodyweight_fat_loss` | BW | Genuinely equipment-free: every prescribed exercise must pass the BW check |

**Principle (owner, 2026-12-06):** never force a Program to support an equipment combination that
compromises its fundamental training purpose. Where a setup is not viable, the right answer is to
recommend a more suitable Program for that person, not to fill the session with weak substitutes. A gap
in a setup marked "where viable" or "evaluated" can therefore be resolved by declaring that setup not
offered for the Program.

If the owner changes these expectations, rerun the survey: the gap list follows.

## 5. Catalog coverage today (187 exercises)

| Pattern | Band | Barbell | Bodyweight | Cable | Dumbbell | Kettlebell | Machine | Smith | Total |
|---|---|---|---|---|---|---|---|---|---|
| carry | · | · | · | · | 2 | · | · | · | 2 |
| core | · | · | 13 | 1 | · | · | · | · | 14 |
| gait | · | · | 5 | · | · | · | 2 | · | 7 |
| hinge | · | 7 | 6 | 1 | 3 | 1 | 1 | 1 | 20 |
| horizontal_pull | 2 | 3 | 1 | 3 | 3 | · | 2 | 1 | 15 |
| horizontal_push | 1 | 4 | 6 | · | 3 | · | 1 | 1 | 16 |
| isolation | 8 | 5 | 7 | 10 | 17 | · | 13 | · | 60 |
| lunge | · | · | 5 | · | 3 | · | · | · | 8 |
| mobility | · | · | 9 | · | · | · | · | · | 9 |
| rotation | · | · | 1 | 1 | · | · | · | · | 2 |
| squat | 1 | 2 | 4 | · | 2 | · | 2 | 1 | 12 |
| vertical_pull | 2 | 1 | 3 | 5 | · | · | 1 | · | 12 |
| vertical_push | · | 1 | 4 | · | 2 | · | 2 | 1 | 10 |

This is the baseline for the comprehensive catalog audit (QA-09), which also covers custom routines
and Quick Sessions, not only Program needs.

## 6. Full matrix

### `advanced_fat_loss`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Barbell Back Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat, Wall Sit |
| Bench Press | close: Dumbbell Press, Incline Dumbbell Press | close: Dumbbell Press, Incline Dumbbell Press | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Chin-Up | close: Band Lat Pulldown | ✓ | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Dumbbell Shoulder Press | ✓ | ✓ | ✓ | close: Pike Push-Up |
| Goblet Squat | ✓ | ✓ | ✓ | close: Bodyweight Squat, Wall Sit |
| Hanging Knee Raise | close: Lying Leg Raise, Reverse Crunch | ✓ | close: Lying Leg Raise, Reverse Crunch | close: Lying Leg Raise, Reverse Crunch |
| Hanging Leg Raise | close: Lying Leg Raise, Reverse Crunch | ✓ | close: Lying Leg Raise, Reverse Crunch | close: Lying Leg Raise, Reverse Crunch |
| High Knees | ✓ | ✓ | ✓ | ✓ |
| Incline Dumbbell Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Jumping Jack | ✓ | ✓ | ✓ | ✓ |
| Kettlebell Swing | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | related: Bodyweight Good Morning |
| Lat Pulldown | direct: Band Lat Pulldown | direct: Band Lat Pulldown | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Lateral Raise | ✓ | ✓ | ✓ | none |
| Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Mountain Climber | ✓ | ✓ | ✓ | ✓ |
| Plank | ✓ | ✓ | ✓ | ✓ |
| Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | related: Bodyweight Good Morning |
| Seated Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Standing Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | close: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Trap Bar Deadlift | close: Dumbbell Romanian Deadlift | close: Dumbbell Romanian Deadlift | close: Dumbbell Romanian Deadlift | related: Bodyweight Good Morning |
| Tricep Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |
| Walking Lunge | ✓ | ✓ | ✓ | close: Reverse Lunge, Split Squat |

### `advanced_home_strength`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Arnold Press | ✓ | ✓ | ✓ | close: Pike Push-Up |
| Band Bicep Curl | ✓ | ✓ | direct: Bicep Curl | none |
| Band Chest Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Band Lateral Raise | ✓ | ✓ | direct: Lateral Raise | none |
| Band Pull-Apart | ✓ | ✓ | direct: Rear Delt Fly | none |
| Band Row | ✓ | ✓ | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Band Triceps Extension | ✓ | ✓ | direct: Overhead Tricep Extension | none |
| Bicep Curl | ✓ | ✓ | ✓ | none |
| Concentration Curl | ✓ | ✓ | ✓ | none |
| Dead Bug | ✓ | ✓ | ✓ | ✓ |
| Decline Push-Up | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Dumbbell Romanian Deadlift | ✓ | ✓ | ✓ | related: Bodyweight Good Morning |
| Dumbbell Row | ✓ | ✓ | ✓ | none |
| Dumbbell Shoulder Press | ✓ | ✓ | ✓ | close: Pike Push-Up |
| Dumbbell Shrug | ✓ | ✓ | ✓ | none |
| Dumbbell Squat | ✓ | ✓ | ✓ | close: Bodyweight Squat, Wall Sit |
| Front Raise | ✓ | ✓ | ✓ | none |
| Goblet Squat | ✓ | ✓ | ✓ | close: Bodyweight Squat, Wall Sit |
| Hammer Curl | ✓ | ✓ | ✓ | none |
| Lateral Lunge | ✓ | ✓ | ✓ | ✓ |
| Lateral Raise | ✓ | ✓ | ✓ | none |
| Lying Leg Raise | ✓ | ✓ | ✓ | ✓ |
| Overhead Tricep Extension | ✓ | ✓ | ✓ | none |
| Pike Push-Up | ✓ | ✓ | ✓ | ✓ |
| Push-Up | ✓ | ✓ | ✓ | ✓ |
| Rear Delt Fly | ✓ | ✓ | ✓ | none |
| Reverse Crunch | ✓ | ✓ | ✓ | ✓ |
| Reverse Lunge | ✓ | ✓ | ✓ | ✓ |
| Side Plank | ✓ | ✓ | ✓ | ✓ |
| Single-Leg Glute Bridge | ✓ | ✓ | ✓ | ✓ |
| Single-Leg Hip Thrust | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge |
| Single-Leg Romanian Deadlift | ✓ | ✓ | ✓ | related: Bodyweight Good Morning |
| Split Squat | ✓ | ✓ | ✓ | ✓ |
| Standing Hip Abduction | ✓ | ✓ | close: Side-Lying Hip Abduction | close: Side-Lying Hip Abduction |
| Superman | ✓ | ✓ | ✓ | ✓ |
| Triceps Kickback | ✓ | ✓ | ✓ | none |
| Walking Lunge | ✓ | ✓ | ✓ | close: Reverse Lunge, Split Squat |

### `advanced_muscle`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Barbell Back Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat, Wall Sit |
| Barbell Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl | none |
| Barbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Bench Press | close: Dumbbell Press, Incline Dumbbell Press | close: Dumbbell Press, Incline Dumbbell Press | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Bulgarian Split Squat | ✓ | ✓ | direct: Walking Lunge | close: Reverse Lunge, Split Squat |
| Cable Crunch | close: Crunches, Sit-Up | close: Crunches, Sit-Up | close: Crunches, Sit-Up | close: Crunches, Sit-Up |
| Cable Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl | none |
| Cable Fly | direct: Dumbbell Fly | direct: Dumbbell Fly | close: Floor Dumbbell Fly | none |
| Cable Lateral Raise | close: Lateral Raise, Band Lateral Raise | close: Lateral Raise, Band Lateral Raise | close: Lateral Raise | none |
| Chest-Supported Row | direct: Chest-Supported Dumbbell Row, Band Row | direct: Chest-Supported Dumbbell Row, Band Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Close-Grip Bench Press | close: Dumbbell Press, Incline Dumbbell Press | close: Dumbbell Press, Incline Dumbbell Press | close: Dumbbell Floor Press, Close-Grip Push-Up | close: Close-Grip Push-Up |
| Conventional Deadlift | close: Dumbbell Romanian Deadlift | close: Dumbbell Romanian Deadlift | close: Dumbbell Romanian Deadlift | related: Bodyweight Good Morning |
| Face Pull | direct: Band Face Pull | direct: Band Face Pull | related: Rear Delt Fly | none |
| Front Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat, Wall Sit |
| Hack Squat | direct: Goblet Squat, Dumbbell Squat | direct: Goblet Squat, Dumbbell Squat | direct: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat, Wall Sit |
| Hammer Curl | ✓ | ✓ | ✓ | none |
| Hanging Leg Raise | close: Lying Leg Raise, Reverse Crunch | ✓ | close: Lying Leg Raise, Reverse Crunch | close: Lying Leg Raise, Reverse Crunch |
| Hip Thrust | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge |
| Incline Bench Press | direct: Incline Dumbbell Press | direct: Incline Dumbbell Press | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Incline Dumbbell Curl | ✓ | ✓ | close: Bicep Curl, Hammer Curl | none |
| Incline Dumbbell Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Lat Pulldown | direct: Band Lat Pulldown | direct: Band Lat Pulldown | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Lateral Raise | ✓ | ✓ | ✓ | none |
| Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Leg Extension | close: Band Leg Extension | close: Band Leg Extension | none | none |
| Leg Press | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat |
| Machine Shoulder Press | direct: Dumbbell Shoulder Press | direct: Dumbbell Shoulder Press | direct: Dumbbell Shoulder Press | close: Pike Push-Up |
| Overhead Cable Triceps Extension | close: Overhead Tricep Extension, Triceps Kickback | close: Overhead Tricep Extension, Triceps Kickback | close: Overhead Tricep Extension, Triceps Kickback | none |
| Overhead Press | direct: Arnold Press | direct: Arnold Press | direct: Arnold Press | close: Pike Push-Up |
| Pull-Up | close: Band Lat Pulldown | ✓ | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Reverse Pec Deck | close: Rear Delt Fly, Band Pull-Apart | close: Rear Delt Fly, Band Pull-Apart | close: Rear Delt Fly | none |
| Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | related: Bodyweight Good Morning |
| Rope Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |
| Seated Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Seated Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Seated Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Single-Arm Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Skull Crusher | close: Overhead Tricep Extension, Triceps Kickback | close: Overhead Tricep Extension, Triceps Kickback | close: Overhead Tricep Extension, Triceps Kickback | none |
| Standing Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | close: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Tricep Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |

### `bodyweight_fat_loss`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Bicycle Crunch | ✓ | ✓ | ✓ | ✓ |
| Bird Dog | ✓ | ✓ | ✓ | ✓ |
| Bodyweight Squat | ✓ | ✓ | ✓ | ✓ |
| Dead Bug | ✓ | ✓ | ✓ | ✓ |
| Glute Bridge | ✓ | ✓ | ✓ | ✓ |
| High Knees | ✓ | ✓ | ✓ | ✓ |
| Jumping Jack | ✓ | ✓ | ✓ | ✓ |
| Knee Push-Up | ✓ | ✓ | ✓ | ✓ |
| Lateral Lunge | ✓ | ✓ | ✓ | ✓ |
| March in Place | ✓ | ✓ | ✓ | ✓ |
| Mountain Climber | ✓ | ✓ | ✓ | ✓ |
| Plank | ✓ | ✓ | ✓ | ✓ |
| Push-Up | ✓ | ✓ | ✓ | ✓ |
| Reverse Lunge | ✓ | ✓ | ✓ | ✓ |
| Side Plank | ✓ | ✓ | ✓ | ✓ |
| Single-Leg Glute Bridge | ✓ | ✓ | ✓ | ✓ |
| Split Squat | ✓ | ✓ | ✓ | ✓ |
| Step Jack | ✓ | ✓ | ✓ | ✓ |
| Superman | ✓ | ✓ | ✓ | ✓ |
| Wall Sit | ✓ | ✓ | ✓ | ✓ |

### `bodyweight_foundations`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| 90/90 Hip Rotation | ✓ | ✓ | ✓ | ✓ |
| Bicycle Crunch | ✓ | ✓ | ✓ | ✓ |
| Bird Dog | ✓ | ✓ | ✓ | ✓ |
| Bodyweight Squat | ✓ | ✓ | ✓ | ✓ |
| Cat-Cow | ✓ | ✓ | ✓ | ✓ |
| Dead Bug | ✓ | ✓ | ✓ | ✓ |
| Diaphragmatic Breathing | ✓ | ✓ | ✓ | ✓ |
| Glute Bridge | ✓ | ✓ | ✓ | ✓ |
| High Knees | ✓ | ✓ | ✓ | ✓ |
| Knee Push-Up | ✓ | ✓ | ✓ | ✓ |
| Kneeling Hip Flexor Stretch | ✓ | ✓ | ✓ | ✓ |
| Lateral Lunge | ✓ | ✓ | ✓ | ✓ |
| March in Place | ✓ | ✓ | ✓ | ✓ |
| Mountain Climber | ✓ | ✓ | ✓ | ✓ |
| Pike Lean | ✓ | ✓ | ✓ | ✓ |
| Plank | ✓ | ✓ | ✓ | ✓ |
| Push-Up | ✓ | ✓ | ✓ | ✓ |
| Quadruped Thoracic Rotation | ✓ | ✓ | ✓ | ✓ |
| Reverse Crunch | ✓ | ✓ | ✓ | ✓ |
| Reverse Lunge | ✓ | ✓ | ✓ | ✓ |
| Russian Twist | ✓ | ✓ | ✓ | ✓ |
| Side Plank | ✓ | ✓ | ✓ | ✓ |
| Single-Leg Glute Bridge | ✓ | ✓ | ✓ | ✓ |
| Split Squat | ✓ | ✓ | ✓ | ✓ |
| Standing Ankle Rock | ✓ | ✓ | ✓ | ✓ |
| Step Jack | ✓ | ✓ | ✓ | ✓ |
| Superman | ✓ | ✓ | ✓ | ✓ |
| Supine Hamstring Stretch | ✓ | ✓ | ✓ | ✓ |
| Supine Spinal Twist | ✓ | ✓ | ✓ | ✓ |
| Wall Push-Up | ✓ | ✓ | ✓ | ✓ |
| Wall Sit | ✓ | ✓ | ✓ | ✓ |
| Wall Slide | ✓ | ✓ | ✓ | ✓ |

### `fat_loss_blueprint`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Bicep Curl | ✓ | ✓ | ✓ | none |
| Bulgarian Split Squat | ✓ | ✓ | direct: Walking Lunge | close: Reverse Lunge, Split Squat |
| Cable Crunch | close: Crunches, Sit-Up | close: Crunches, Sit-Up | close: Crunches, Sit-Up | close: Crunches, Sit-Up |
| Cable Lateral Raise | close: Lateral Raise, Band Lateral Raise | close: Lateral Raise, Band Lateral Raise | close: Lateral Raise | none |
| Chest-Supported Row | direct: Chest-Supported Dumbbell Row, Band Row | direct: Chest-Supported Dumbbell Row, Band Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Dead Bug | ✓ | ✓ | ✓ | ✓ |
| Dumbbell Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Dumbbell Row | ✓ | ✓ | ✓ | none |
| Dumbbell Shoulder Press | ✓ | ✓ | ✓ | close: Pike Push-Up |
| Face Pull | direct: Band Face Pull | direct: Band Face Pull | related: Rear Delt Fly | none |
| Farmer Carry | ✓ | ✓ | ✓ | none |
| Goblet Squat | ✓ | ✓ | ✓ | close: Bodyweight Squat, Wall Sit |
| Hammer Curl | ✓ | ✓ | ✓ | none |
| Hanging Knee Raise | close: Lying Leg Raise, Reverse Crunch | ✓ | close: Lying Leg Raise, Reverse Crunch | close: Lying Leg Raise, Reverse Crunch |
| Hip Thrust | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge |
| Incline Dumbbell Curl | ✓ | ✓ | close: Bicep Curl, Hammer Curl | none |
| Incline Dumbbell Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Lat Pulldown | direct: Band Lat Pulldown | direct: Band Lat Pulldown | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Lateral Raise | ✓ | ✓ | ✓ | none |
| Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Leg Press | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat |
| Machine Shoulder Press | direct: Dumbbell Shoulder Press | direct: Dumbbell Shoulder Press | direct: Dumbbell Shoulder Press | close: Pike Push-Up |
| Neutral-Grip Lat Pulldown | close: Band Lat Pulldown | close: Chin-Up, Pull-Up | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Overhead Tricep Extension | ✓ | ✓ | ✓ | none |
| Pec Deck | direct: Dumbbell Fly | direct: Dumbbell Fly | close: Floor Dumbbell Fly | none |
| Plank | ✓ | ✓ | ✓ | ✓ |
| Reverse Pec Deck | close: Rear Delt Fly, Band Pull-Apart | close: Rear Delt Fly, Band Pull-Apart | close: Rear Delt Fly | none |
| Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | related: Bodyweight Good Morning |
| Rope Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |
| Seated Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Seated Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Seated Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Single-Arm Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Split Squat | ✓ | ✓ | ✓ | ✓ |
| Standing Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | close: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Tricep Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |
| Walking Lunge | ✓ | ✓ | ✓ | close: Reverse Lunge, Split Squat |

### `glute_builder`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Barbell Back Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat, Wall Sit |
| Bicep Curl | ✓ | ✓ | ✓ | none |
| Bulgarian Split Squat | ✓ | ✓ | direct: Walking Lunge | close: Reverse Lunge, Split Squat |
| Cable Kickback | related: Bodyweight Donkey Kick | related: Bodyweight Donkey Kick | related: Bodyweight Donkey Kick | related: Bodyweight Donkey Kick |
| Cable Pull-Through | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Bodyweight Good Morning |
| Chest-Supported Dumbbell Row | ✓ | ✓ | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Dead Bug | ✓ | ✓ | ✓ | ✓ |
| Dumbbell Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Dumbbell Row | ✓ | ✓ | ✓ | none |
| Dumbbell Shoulder Press | ✓ | ✓ | ✓ | close: Pike Push-Up |
| Dumbbell Step-Up | ✓ | ✓ | direct: Walking Lunge | close: Reverse Lunge, Split Squat |
| Face Pull | direct: Band Face Pull | direct: Band Face Pull | related: Rear Delt Fly | none |
| Goblet Squat | ✓ | ✓ | ✓ | close: Bodyweight Squat, Wall Sit |
| Hammer Curl | ✓ | ✓ | ✓ | none |
| Hip Thrust | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge |
| Incline Dumbbell Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Lat Pulldown | direct: Band Lat Pulldown | direct: Band Lat Pulldown | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Lateral Raise | ✓ | ✓ | ✓ | none |
| Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Leg Press | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat |
| Neutral-Grip Lat Pulldown | close: Band Lat Pulldown | close: Chin-Up, Pull-Up | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Overhead Tricep Extension | ✓ | ✓ | ✓ | none |
| Plank | ✓ | ✓ | ✓ | ✓ |
| Reverse Lunge | ✓ | ✓ | ✓ | ✓ |
| Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | related: Bodyweight Good Morning |
| Seated Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Seated Hip Abduction | close: Standing Hip Abduction, Side-Lying Hip Abduction | close: Standing Hip Abduction, Side-Lying Hip Abduction | close: Side-Lying Hip Abduction | close: Side-Lying Hip Abduction |
| Single-Leg Hip Thrust | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge |
| Standing Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | close: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Standing Hip Abduction | ✓ | ✓ | close: Side-Lying Hip Abduction | close: Side-Lying Hip Abduction |
| Tricep Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |
| Walking Lunge | ✓ | ✓ | ✓ | close: Reverse Lunge, Split Squat |

### `home_strength`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Band Chest Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Band Row | ✓ | ✓ | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Bicep Curl | ✓ | ✓ | ✓ | none |
| Bicycle Crunch | ✓ | ✓ | ✓ | ✓ |
| Dead Bug | ✓ | ✓ | ✓ | ✓ |
| Dumbbell Romanian Deadlift | ✓ | ✓ | ✓ | related: Bodyweight Good Morning |
| Dumbbell Row | ✓ | ✓ | ✓ | none |
| Dumbbell Shoulder Press | ✓ | ✓ | ✓ | close: Pike Push-Up |
| Dumbbell Squat | ✓ | ✓ | ✓ | close: Bodyweight Squat, Wall Sit |
| Glute Bridge | ✓ | ✓ | ✓ | ✓ |
| Goblet Squat | ✓ | ✓ | ✓ | close: Bodyweight Squat, Wall Sit |
| Lateral Raise | ✓ | ✓ | ✓ | none |
| March in Place | ✓ | ✓ | ✓ | ✓ |
| Mountain Climber | ✓ | ✓ | ✓ | ✓ |
| Overhead Tricep Extension | ✓ | ✓ | ✓ | none |
| Plank | ✓ | ✓ | ✓ | ✓ |
| Push-Up | ✓ | ✓ | ✓ | ✓ |
| Side Plank | ✓ | ✓ | ✓ | ✓ |
| Single-Leg Romanian Deadlift | ✓ | ✓ | ✓ | related: Bodyweight Good Morning |
| Step Jack | ✓ | ✓ | ✓ | ✓ |
| Walking Lunge | ✓ | ✓ | ✓ | close: Reverse Lunge, Split Squat |

### `muscle_gain`

| Exercise | C | D | A | BW |
|---|---|---|---|---|
| Barbell Back Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat, Wall Sit |
| Barbell Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl | none |
| Barbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Bench Press | close: Dumbbell Press, Incline Dumbbell Press | close: Dumbbell Press, Incline Dumbbell Press | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Bicep Curl | ✓ | ✓ | ✓ | none |
| Bulgarian Split Squat | ✓ | ✓ | direct: Walking Lunge | close: Reverse Lunge, Split Squat |
| Cable Crunch | close: Crunches, Sit-Up | close: Crunches, Sit-Up | close: Crunches, Sit-Up | close: Crunches, Sit-Up |
| Cable Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl, Band Bicep Curl | direct: Bicep Curl | none |
| Cable Fly | direct: Dumbbell Fly | direct: Dumbbell Fly | close: Floor Dumbbell Fly | none |
| Cable Lateral Raise | close: Lateral Raise, Band Lateral Raise | close: Lateral Raise, Band Lateral Raise | close: Lateral Raise | none |
| Chest-Supported Row | direct: Chest-Supported Dumbbell Row, Band Row | direct: Chest-Supported Dumbbell Row, Band Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Dead Bug | ✓ | ✓ | ✓ | ✓ |
| Dumbbell Shoulder Press | ✓ | ✓ | ✓ | close: Pike Push-Up |
| Face Pull | direct: Band Face Pull | direct: Band Face Pull | related: Rear Delt Fly | none |
| Farmer Carry | ✓ | ✓ | ✓ | none |
| Hack Squat | direct: Goblet Squat, Dumbbell Squat | direct: Goblet Squat, Dumbbell Squat | direct: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat, Wall Sit |
| Hammer Curl | ✓ | ✓ | ✓ | none |
| Hanging Knee Raise | close: Lying Leg Raise, Reverse Crunch | ✓ | close: Lying Leg Raise, Reverse Crunch | close: Lying Leg Raise, Reverse Crunch |
| Hanging Leg Raise | close: Lying Leg Raise, Reverse Crunch | ✓ | close: Lying Leg Raise, Reverse Crunch | close: Lying Leg Raise, Reverse Crunch |
| Hip Thrust | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge | close: Glute Bridge, Single-Leg Glute Bridge |
| Incline Bench Press | direct: Incline Dumbbell Press | direct: Incline Dumbbell Press | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Incline Dumbbell Curl | ✓ | ✓ | close: Bicep Curl, Hammer Curl | none |
| Incline Dumbbell Press | ✓ | ✓ | close: Push-Up, Knee Push-Up | close: Push-Up, Knee Push-Up |
| Lat Pulldown | direct: Band Lat Pulldown | direct: Band Lat Pulldown | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Lateral Raise | ✓ | ✓ | ✓ | none |
| Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Leg Extension | close: Band Leg Extension | close: Band Leg Extension | none | none |
| Leg Press | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Goblet Squat, Dumbbell Squat | close: Bodyweight Squat |
| Machine Shoulder Press | direct: Dumbbell Shoulder Press | direct: Dumbbell Shoulder Press | direct: Dumbbell Shoulder Press | close: Pike Push-Up |
| Neutral-Grip Lat Pulldown | close: Band Lat Pulldown | close: Chin-Up, Pull-Up | related: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Overhead Cable Triceps Extension | close: Overhead Tricep Extension, Triceps Kickback | close: Overhead Tricep Extension, Triceps Kickback | close: Overhead Tricep Extension, Triceps Kickback | none |
| Overhead Press | direct: Arnold Press | direct: Arnold Press | direct: Arnold Press | close: Pike Push-Up |
| Overhead Tricep Extension | ✓ | ✓ | ✓ | none |
| Pec Deck | direct: Dumbbell Fly | direct: Dumbbell Fly | close: Floor Dumbbell Fly | none |
| Plank | ✓ | ✓ | ✓ | ✓ |
| Reverse Lunge | ✓ | ✓ | ✓ | ✓ |
| Reverse Pec Deck | close: Rear Delt Fly, Band Pull-Apart | close: Rear Delt Fly, Band Pull-Apart | close: Rear Delt Fly | none |
| Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | close: Dumbbell Romanian Deadlift, Single-Leg Romanian Deadlift | related: Bodyweight Good Morning |
| Rope Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |
| Seated Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Seated Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise | related: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Seated Leg Curl | close: Slider Leg Curl, Hamstring Walkout | close: Slider Leg Curl, Hamstring Walkout | close: Hamstring Walkout | close: Hamstring Walkout |
| Single-Arm Cable Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Chest-Supported Dumbbell Row | close: Dumbbell Row, Dumbbell Bent-Over Row | none |
| Standing Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | direct: Standing Dumbbell Calf Raise | close: Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise |
| Straight-Arm Pulldown | close: Dumbbell Pullover, Floor Dumbbell Pullover | close: Dumbbell Pullover, Floor Dumbbell Pullover | close: Floor Dumbbell Pullover | none |
| Tricep Pushdown | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension, Band Triceps Extension | direct: Overhead Tricep Extension | none |
| Walking Lunge | ✓ | ✓ | ✓ | close: Reverse Lunge, Split Squat |

