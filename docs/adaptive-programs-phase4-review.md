# Adaptive Programs — Phase 4 review package: Muscle Gain home workouts (DRAFT, revision 5)

> **Generated** by `node benchmarks/muscle-gain-home-report.js --write` from the draft in
> `benchmarks/muscle-gain-home.js`. Do not edit by hand; `muscle-gain-home.test.js` fails if this
> file differs from a fresh run. **Nothing here is published:** no page loads these workouts, no
> migration writes them, and no production Program is changed (roadmap 4.3.9H, plan §7).
> Revision 4 (never over the selected length, approved 2026-12-06 subject to the owner's final review of the
> coverage and volume trade-offs in §9) uses the 177-exercise catalog (release 2, live since 2026-12-05:
> `docs/adaptive-programs-catalog-release-2.md`). §2 compares it with revision 2 on the 170-row catalog;
> `docs/adaptive-programs-phase4-rev4-proposal.md` compares it with revision 3.
> **Revision 5 (2026-12-30, for the owner's review, not stored yet):** §3 item 8. Production holds revision 4.

## 1. Result

| Check | Result |
|---|---|
| Workouts | 13 (one per scheduled Muscle Gain session; legacy Push/Pull/Legs stay gym-only) |
| Matrix | 5,120 weekly runs = 2 levels × 5 day counts × 4 lengths × 128 equipment combinations (the loop band doubles the earlier 2,560) |
| Hard checks, full volume | 5120 / 5120 pass |
| Hard checks, beginner first-two-weeks ramp | 5120 / 5120 pass |
| Longest session over its length | 0 min (limit 0: never over the selected length), detailed estimate |
| reviewSlots gate (§10.16) | 0 errors in all 13 workouts |
| Weeks with review triggers | 4761 / 5120; reference kit C: 31 / 40, fully equipped D: 0 / 40 |
| Adapted sessions where moved sets gave way to the length | 3464 of 13312 |
| Adapted sessions shortened by their own length plan | 7192 of 13312 |
| Essentials after substitution | every essential with a possible stand-in is kept at or above its minimum sets in all 10,240 weeks (hard check); none possible: pull_a Chin-Up in 1152 sessions, pull_b Chin-Up in 576 sessions (no bar, bands or loop band; its sets move to a row) |

**Hard checks** (any failure blocks): every exercise possible with the combination; the generated
schedule equals the approved split for the day count (written out independently, not read from the
generator); every exercise belongs to its session's workout; every session within its length (never over,
detailed estimate); no unresolved exercise; no exercise twice in a session; no exercise above 5 sets;
every essential that can be done is kept at or above its minimum sets after substitutions;
no ability-gated exercise (Chin-Up, Pull-Up, Dips, Pistol Squat, Hanging Knee Raise, Hanging Leg Raise) in a beginner week; no weight or
progression carried between exercises; every exercise known to the catalog.

**Review triggers** (owner review, never failures, never fixed by adding sets): effective volume below
80% of the gym; a movement pattern the gym trains that the home week lacks; a hard session (6+ direct
sets) bigger than the gym's or more hard back-to-back days; more than 10 direct sets for one muscle in
a session or 20 in a week where the gym has fewer.

## 2. Before and after catalog release 2

"Before" is revision 2 on the 170-row catalog, live until 2026-12-05 (`benchmarks/muscle-gain-home-rev2-snapshot.json`,
captured before any release-2 change). "After" is this revision on the 177-row catalog, live since 2026-12-05,
with the demand-based rest defaults and tempo timing. The before matrix had no loop band, so
trigger counts are compared on the 64 combinations without one (half the after matrix).

**Review triggers** (weeks, lowest share of the gym where it applies), same 64 combinations:

| Trigger | Before | After |
|---|---|---|
| coverage core | — | 24 |
| coverage isolation | 32 | — |
| coverage lunge | — | 64 |
| coverage vertical_pull | 1440 | 1920 |
| coverage vertical_push | — | 32 |
| excess Back week_direct | 16 | — |
| excess Chest session_direct | — | 32 |
| excess Chest week_direct | — | 32 |
| excess Core week_direct | 224 | 232 |
| excess Quads session_direct | 8 | — |
| excess Quads week_direct | 8 | — |
| recovery Back back_to_back | 62 | 40 |
| recovery Biceps session_sets | 108 | 16 |
| recovery Chest session_sets | 32 | 32 |
| recovery Hamstrings session_sets | 64 | — |
| recovery Quads session_sets | 12 | — |
| recovery Shoulders session_sets | 136 | 128 |
| volume Back | 916 (41%) | 1324 (62%) |
| volume Biceps | 252 (69%) | 492 (62%) |
| volume Calves | 128 (50%) | 176 (50%) |
| volume Chest | 304 (57%) | 96 (64%) |
| volume Core | — | 288 (0%) |
| volume Glutes | — | 120 (77%) |
| volume Hamstrings | 452 (0%) | 736 (43%) |
| volume Quads | 224 (73%) | 388 (73%) |
| volume Shoulders | 12 (67%) | 530 (38%) |
| volume Triceps | — | 224 (60%) |
| **Weeks with any trigger** | 1954 | 2440 |

**Movement coverage lost** (weeks where the gym trains a pattern the home week lacks): vertical pull 1440 → 1920; isolation 32 → 0. With a loop band as well, beginners with a bar get the Band-Assisted Chin-Up: 960 of 2560 loop-band weeks lose vertical pull (only those with no bar and no band + anchor).

**Absolute weekly volume, before → after** (effective sets; % of the like-for-like gym week), 60 minutes,
intermediate, for the two kits that changed most:

Kit A (Dumbbells only):

| Muscle | 2 days | 3 days | 4 days | 5 days | 6 days |
|---|---|---|---|---|---|
| Chest | 7 (175%) → 4 (100%) | 10 (143%) → 7 (100%) | 8 (100%) | 9 (82%) → 10.5 (95%) | 10 (71%) → 11.5 (82%) |
| Back | 7 (70%) → 10 (100%) | 11.5 (79%) → 14.5 (100%) | 10.5 (68%) | 12 (62%) → 17.5 (90%) | 14 (56%) → 22 (88%) |
| Shoulders | 6 (100%) | 9 (100%) | 9 (100%) | 13 (108%) → 12 (100%) | 20 (111%) → 18 (100%) |
| Biceps | 6.5 (81%) → 7 (88%) | 11 (116%) → 8.5 (89%) | 10.5 (81%) | 16 (103%) → 14.5 (94%) | 19 (97%) → 18 (92%) |
| Triceps | 8 (123%) → 5.5 (85%) | 9.5 (119%) → 7 (88%) | 11.5 (100%) | 14 (104%) | 18 (106%) |
| Quads | 7 (100%) | 10 (100%) | 15 (88%) → 14 (88%) | 15 (88%) | 16 (80%) → 15 (75%) |
| Hamstrings | 6 (100%) | 9 (75%) → 12 (100%) | 11.5 (88%) → 14.5 (112%) | 11.5 (96%) → 13.5 (113%) | 7 (78%) → 11 (122%) |
| Glutes | 6.5 (100%) | 9.5 (100%) → 11 (116%) | 15.5 (115%) → 16.5 (122%) | 15.5 (119%) → 16.5 (127%) | 14.5 (116%) → 16 (128%) |
| Calves | 0 | 0 → 2 | 8 (133%) → 6 (100%) | 8 (133%) | 8 (133%) |
| Core | 3 (100%) | 4.5 (100%) | 10.5 (117%) → 7.5 (83%) | 16.5 (110%) → 13.5 (90%) | 20 (133%) |

Kit B (Dumbbells + bench):

| Muscle | 2 days | 3 days | 4 days | 5 days | 6 days |
|---|---|---|---|---|---|
| Chest | 4 (100%) | 7 (100%) | 8 (100%) | 12.5 (114%) | 15.5 (111%) |
| Back | 10 (100%) | 17.5 (121%) → 14.5 (100%) | 10.5 (68%) | 17.5 (90%) | 22 (88%) → 25 (100%) |
| Shoulders | 6 (100%) | 9 (100%) | 9 (100%) | 12 (100%) | 18 (100%) |
| Biceps | 8 (100%) → 7 (88%) | 11 (116%) → 8.5 (89%) | 10.5 (81%) | 14.5 (94%) | 19 (97%) → 19.5 (100%) |
| Triceps | 6.5 (100%) → 5.5 (85%) | 8 (100%) → 7 (88%) | 11.5 (100%) | 13.5 (100%) | 17 (100%) |
| Quads | 7 (100%) | 10 (100%) | 15 (88%) → 14 (88%) | 15 (88%) | 16 (80%) → 15 (75%) |
| Hamstrings | 6 (100%) | 9 (75%) → 12 (100%) | 11.5 (88%) → 14.5 (112%) | 11.5 (96%) → 13.5 (113%) | 7 (78%) → 11 (122%) |
| Glutes | 6.5 (100%) | 9.5 (100%) → 11 (116%) | 15.5 (115%) → 16.5 (122%) | 15.5 (119%) → 16.5 (127%) | 14.5 (116%) → 16 (128%) |
| Calves | 0 | 0 → 2 | 8 (133%) → 6 (100%) | 8 (133%) | 8 (133%) |
| Core | 3 (100%) | 4.5 (100%) | 13.5 (150%) → 6 (67%) | 16.5 (110%) → 12 (80%) | 20 (133%) → 18 (120%) |

**Session minutes, before → after** (intermediate, kit D / kit A; one number where unchanged):

| Session | 30 | 45 | 60 | 90 |
|---|---|---|---|---|
| full_a | 28→30 / 29→30 | 46→45 / 42→45 | 57→58 / 61→58 | 86→84 / 83→86 |
| full_b | 28→29 / 31→30 | 47→43 / 45→44 | 55→57 / 57→59 | 83→88 / 81→87 |
| full_c | 30→29 / 28→30 | 45 / 40→41 | 52→56 / 54→57 | 81→82 / 74→78 |
| upper_a | 31→27 / 30 | 45→43 / 47→44 | 59→60 / 56→59 | 85→84 / 82→86 |
| lower_a | 28→30 / 30→26 | 47→42 / 46→43 | 60→54 / 57→56 | 82→89 / 82→89 |
| upper_b | 30 / 31→30 | 46→42 / 46→45 | 57→60 / 56→54 | 82→83 / 68→71 |
| lower_b | 31→30 / 31→29 | 46→42 / 46→44 | 62→55 / 61→56 | 85→84 / 77→83 |
| push_a | 32→30 / 31→25 | 47→44 / 43→45 | 54→55 / 53→55 | 89→90 / 86→88 |
| pull_a | 31→29 / 28→29 | 44 / 42→44 | 55→57 / 53→57 | 91→89 / 70→85 |
| legs_a | 31→26 / 31→27 | 46→43 / 47→43 | 59 / 55→58 | 88→89 / 80→86 |
| push_b | 31→29 / 30→24 | 46→43 / 42→44 | 53→55 / 53→55 | 79→88 / 74→83 |
| pull_b | 31→29 / 32→29 | 47→44 / 45→43 | 58→60 / 62→53 | 89→90 / 68→75 |
| legs_b | 32→30 / 31→27 | 46→43 / 46→43 | 59→57 / 56→59 | 83→89 / 77→83 |

Minutes move both ways: heavy compound lifts now keep up to 150 s of rest and tempo exercises are
timed as performed (longer), while the two-arm row and the two-leg hip thrust replace one-sided
exercises (shorter). The length plan decides what fits; every session still ends within its length.

## 3. What changed in revisions 3, 4 and 5

1. **Catalog release 2** (live since 2026-12-05): Dumbbell Bent-Over Row is the first option for every row slot
   without a bench and the last-resort restructure for a vertical pull; Floor Dumbbell Pullover covers
   the straight-arm slot without a bench; Dumbbell Hip Thrust is written for the hip thrust (bench),
   single-leg bridge without one; Hamstring Walkout covers the leg curl without sliders; Close-Grip
   Push-Up is the close-grip press (beginner: Knee Push-Up with narrow hands); Bench Dip is never automatic.
2. **Vertical pull by ability, not a fixed ladder.** Written: Chin-Up. A beginner is never assumed able
   to do one, and since 2026-12-06 neither is anyone else without the ability on record: the beginner option is the Band-Assisted Chin-Up, which needs a pull-up bar **and a loop
   band** (a new equipment item: ordinary bands with handles do not count). Negative Chin-Up is offered
   only when the person's ability (holding the top for about 5 s, with a safe box or stair) is on record
   (`ABILITY_REQUIREMENTS`); nothing records abilities yet, so today it is never chosen automatically.
3. **Rest defaults by demand**, not equipment (approved as defaults, the person can always rest longer):
   heavy bilateral compounds (≤ 8 reps at the bottom of the range) up to 150 s; lighter compounds up to
   120 s; unilateral compounds rest after both sides, 90 s heavy / 60 s otherwise; isolation and core
   keep the gym's rest; never longer than the gym.
4. **Tempo timing:** Negative Chin-Up (about 10 s a rep: a 3–5 s lowering and stepping back up) and
   Hamstring Walkout (about 7 s a rep) are timed per rep; a loop band adds 20 s of setup.
5. **Matrix:** 128 equipment combinations with the loop band; the vertical-pull check now knows that a
   beginner with a bar needs a loop band.
6. **Rear delts before arm sets** (flag review, 2026-12-05): Upper A's trim now takes the curl and the
   triceps extension to 2 sets before it cuts the rear-delt exercise. Shoulder flags 156 weeks → 20; no
   added volume, no rest change, no new flag. The calf, chest and core flags were reviewed and kept (§9).
7. **Revision 4: never over the selected length** (owner decision 2026-12-06, option B). Every home plan has
   `overToleranceSec: 0`, so the length plan trims each session to end within the chosen length instead of up
   to 2 minutes past it. Same exercises, order and rest; only what the trim gives up at 30–60 minutes differs.
   The new review triggers are explained in §9 and compared session by session in the revision 4 proposal.
8. **Revision 5: Dead Bug counted on both sides.** Its reps are written per side, but the timer counted one side, so
   sessions with it (Full B, Lower A, Legs A) ran up to about 2 minutes over. The timer is corrected and the length
   plans of those three sessions follow: Full B at 3 days × 30 min takes the shoulder press and chin-up to 2 sets
   before the week's only core work; at 2 days × 60 min it keeps its chest press beside the calf raise; an added
   exercise that no longer fits in full is added with 2 sets. Same exercises and rest. Known limit: 42 of the 256
   two-day 30-minute weeks (a band pulldown, which takes longer to set up) have no direct core exercise.

## 4. Decisions

**Approved 2026-12-05:** the loop band as a separate equipment item (asked for in equipment setup,
Phase 6); demand-based rest defaults (§3.3; defaults, never limits); exercise-specific tempo estimates;
at most five sets on one exercise; essential movements and their minimum sets preserved; and the
remaining back and vertical-pull limitations where the kit allows nothing better (§9).

**Implemented 2026-12-06 (owner decision, PR #173):** ability gating applies to every experience level.
Chin-Up, Pull-Up, Dips, Hanging Knee Raise, Hanging Leg Raise and Pistol Squat are in `ABILITY_REQUIREMENTS`
with Negative Chin-Up; an unknown ability is never treated as a demonstrated one, so an intermediate with a
bar but no chin-up on record gets the slot's options or fallback, like a beginner. Gym Routines are not
adapted by ability (their review is separate). Recording abilities is Phase 6 (equipment setup).

**Approved 2026-12-05 (flag review):** the rear-delt priority in Upper A's trim, and the calf, chest
and core trade-offs as explained in §9, for the pilot. No exercise or set is added just to fill time.

**Approved 2026-12-06:** revision 4, never over the selected length, subject to the owner's final review
of the coverage and volume trade-offs (§9, and the revision 4 proposal). Strict duration is the standard for
future Programs; the live gym Muscle Gain plans keep their 2-minute tolerance pending a separate review.

**Released 2026-12-05:** catalog release 2 (`docs/adaptive-programs-catalog-release-2.md` §10).

## 5. Duration estimate

The live estimate (`WorkoutDuration.MODEL`) counts warm-up, a fixed 45 s per working set, rest and a
75 s changeover. It ignores rep ranges and both sides of unilateral exercises. The detailed estimate
(`DETAILED`, opt-in per plan with `durationModel: 'detailed'`, approved for home 2026-12-04) adds:

| Factor | Detailed estimate |
|---|---|
| Rep range | 10 s + 3.5 s × the range's midpoint per set (8–12 → 45 s, the same as the live estimate) |
| Tempo | `sec_per_rep` replaces the 3.5 s for slow exercises (Negative Chin-Up 10 s, Hamstring Walkout 7 s) |
| Both sides | `per_side` rows work each side in turn + 10 s switch; rest after both sides |
| Rest | as written, between sets |
| Transitions | 75 s changeover per exercise (as live) |
| Equipment setup | `setup_sec` per exercise: 30 s for a door anchor, 20 s for a loop band |
| Timed sets | the prescribed top time, per side when unilateral |

Your length preference is kept: every home plan sets `overToleranceSec: 0`, so an adapted session never
ends past the chosen length (the engine default, still used by the live gym plans, is 2 min) — tested. Each workout table
in §6 shows the gym minutes under both estimates beside the home minutes. The gym's own switch to the
detailed estimate is tracked separately (roadmap 4.3.9H) and not proposed here.

## 6. The 13 workouts beside the gym version

Kits: **D** fully equipped (dumbbells, bench, bands, door anchor, sliders, pull-up bar, step), **C** reference kit (dumbbells, bench, bands, door anchor, sliders), **B** dumbbells + bench, **A** dumbbells only.
Suitability is the gym exercise → home exercise class. Session tables show kits D and A.

### Full A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10, 150s | Dumbbell Squat | 10–15 | 120s | close |  | Goblet Squat 10–15 |  |
| 2 | Bench Press 4×5–10, 150s | Dumbbell Press | 8–12 | 150s | close | Dumbbell Floor Press |  |  |
| 3 | Barbell Row 4×6–10, 150s | Chest-Supported Dumbbell Row | 8–12 | 150s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| 4 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 5 | Bicep Curl 3×10–15, 60s | Bicep Curl | 10–15 | 60s | same |  |  |  |
| 6 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | close | Triceps Kickback |  |  |
| 7 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Lat Pulldown 3×8–12, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown, Band-Assisted Chin-Up, Negative Chin-Up | Band-Assisted Chin-Up 5–10 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Bent-Over Row |
| +2 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| +3 | Standing Calf Raise 3×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + flat bench; dumbbells + bench; bands + door anchor; pull-up bar.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 29 | D | Dumbbell Squat 3 · Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 | 30 |
| 30 | 31 / 29 | A | Dumbbell Squat 3 · Dumbbell Floor Press 3 · Dumbbell Bent-Over Row 3 | 30 |
| 45 | 46 / 44 | D | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 2 | 45 |
| 45 | 46 / 44 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 4 · Dumbbell Romanian Deadlift 2 | 45 |
| 60 | 60 / 59 | D | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 3 · Bicep Curl 2 · Band Triceps Extension 3 | 58 |
| 60 | 60 / 59 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 4 · Dumbbell Romanian Deadlift 3 · Bicep Curl 2 · Triceps Kickback 2 | 58 |
| 90 | 87 / 88 | D | Dumbbell Squat 4 · Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Romanian Deadlift 4 · Bicep Curl 3 · Band Triceps Extension 3 · Plank 3 · Band Lat Pulldown 3 · Lateral Raise 3 | 84 |
| 90 | 87 / 88 | A | Dumbbell Squat 4 · Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 4 · Dumbbell Romanian Deadlift 4 · Bicep Curl 3 · Triceps Kickback 3 · Plank 3 · Lateral Raise 3 · Standing Dumbbell Calf Raise 3 | 86 |

### Full B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bulgarian Split Squat 3×8–10, 120s | Bulgarian Split Squat (each side) | 8–12 | 90s | same | Walking Lunge |  |  |
| 2 | Overhead Press 3×6–10, 120s | Dumbbell Shoulder Press | 8–12 | 120s | close |  |  |  |
| 3 | Lat Pulldown 3×6–10, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown, Band-Assisted Chin-Up, Negative Chin-Up | Band-Assisted Chin-Up 5–10 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Bent-Over Row |
| 4 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 5 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 6 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Barbell Row 3×6–10, 120s | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| +2 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +3 | Hammer Curl 3×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| +4 | Overhead Tricep Extension 3×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| +5 | Standing Calf Raise 3×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + flat bench or dumbbells + step; dumbbells; pull-up bar; dumbbells + bench.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 32 / 30 | D | Bulgarian Split Squat 2 · Dumbbell Shoulder Press 2 · Band Lat Pulldown 3 · Dead Bug 2 | 29 |
| 30 | 32 / 30 | A | Walking Lunge 2 · Dumbbell Shoulder Press 3 · Dumbbell Bent-Over Row 3 · Dead Bug 2 | 30 |
| 45 | 45 / 46 | D | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Dumbbell Romanian Deadlift 2 · Dead Bug 3 | 43 |
| 45 | 45 / 46 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Bent-Over Row 3 · Dumbbell Romanian Deadlift 2 · Lateral Raise 2 · Dead Bug 3 | 44 |
| 60 | 54 / 59 | D | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 · Chest-Supported Dumbbell Row 2 | 57 |
| 60 | 54 / 59 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Bent-Over Row 3 · Dumbbell Romanian Deadlift 3 · Lateral Raise 3 · Dead Bug 3 · Dumbbell Row 3 | 59 |
| 90 | 82 / 87 | D | Bulgarian Split Squat 3 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Dumbbell Romanian Deadlift 4 · Lateral Raise 3 · Dead Bug 3 · Chest-Supported Dumbbell Row 3 · Incline Dumbbell Press 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Standing Dumbbell Calf Raise 3 | 88 |
| 90 | 82 / 87 | A | Walking Lunge 3 · Dumbbell Shoulder Press 3 · Dumbbell Bent-Over Row 3 · Dumbbell Romanian Deadlift 4 · Lateral Raise 3 · Dead Bug 3 · Dumbbell Row 3 · Dumbbell Floor Press 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Standing Dumbbell Calf Raise 3 | 87 |

### Full C

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Leg Press 3×8–12, 120s | Goblet Squat | 10–15 | 120s | close |  |  |  |
| 2 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 3 | Seated Cable Row 3×8–12, 90s | Chest-Supported Dumbbell Row | 8–12 | 90s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| 4 | Face Pull 3×15–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 5 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close | Hamstring Walkout |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 6 | Farmer Carry 3×30–40 s, 60s | Farmer Carry | 30–40 s | 60s | same |  |  |  |
| +1 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| +2 | Lat Pulldown 3×8–12, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown, Band-Assisted Chin-Up, Negative Chin-Up | Band-Assisted Chin-Up 5–10 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Bent-Over Row |
| +3 | Bicep Curl 3×10–15, 60s | Bicep Curl | 10–15 | 60s | same |  |  |  |
| +4 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | close | Triceps Kickback |  |  |
| +5 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + bench; bands; sliders; pull-up bar; bands + door anchor.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 29 / 30 | D | Goblet Squat 2 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 2 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 | 29 |
| 30 | 29 / 30 | A | Goblet Squat 2 · Dumbbell Floor Press 3 · Dumbbell Bent-Over Row 2 · Hamstring Walkout 2 · Standing Dumbbell Calf Raise 2 | 30 |
| 45 | 43 / 45 | D | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 2 · Band Pull-Apart 2 · Slider Leg Curl 3 · Farmer Carry 3 · Standing Dumbbell Calf Raise 2 | 45 |
| 45 | 43 / 45 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Bent-Over Row 2 · Hamstring Walkout 3 · Farmer Carry 3 · Standing Dumbbell Calf Raise 2 | 41 |
| 60 | 57 / 52 | D | Goblet Squat 3 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 · Standing Dumbbell Calf Raise 2 · Dumbbell Romanian Deadlift 3 | 56 |
| 60 | 57 / 52 | A | Goblet Squat 3 · Dumbbell Floor Press 3 · Dumbbell Bent-Over Row 3 · Rear Delt Fly 3 · Hamstring Walkout 3 · Farmer Carry 3 · Standing Dumbbell Calf Raise 2 · Dumbbell Romanian Deadlift 3 | 57 |
| 90 | 77 / 81 | D | Goblet Squat 4 · Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 3 · Slider Leg Curl 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 · Band Lat Pulldown 3 · Bicep Curl 3 · Band Triceps Extension 3 · Lateral Raise 3 | 82 |
| 90 | 77 / 81 | A | Goblet Squat 4 · Dumbbell Floor Press 3 · Dumbbell Bent-Over Row 3 · Rear Delt Fly 3 · Hamstring Walkout 3 · Farmer Carry 3 · Dumbbell Romanian Deadlift 3 · Bicep Curl 3 · Triceps Kickback 3 · Lateral Raise 3 | 78 |

### Upper A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bench Press 4×6–10, 150s | Dumbbell Press | 8–12 | 150s | close | Dumbbell Floor Press |  |  |
| 2 | Barbell Row 4×6–10, 150s | Chest-Supported Dumbbell Row | 8–12 | 150s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| 3 | Dumbbell Shoulder Press 3×8–12, 90s | Dumbbell Shoulder Press | 8–12 | 90s | same |  |  |  |
| 4 | Lat Pulldown 3×8–12, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown, Band-Assisted Chin-Up, Negative Chin-Up | Band-Assisted Chin-Up 5–10 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Bent-Over Row |
| 5 | Face Pull 3×12–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 6 | Bicep Curl 3×10–15, 60s | Bicep Curl | 10–15 | 60s | same |  |  |  |
| 7 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | close | Triceps Kickback |  |  |
| 8 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +2 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| +3 | Hammer Curl 2×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| +4 | Overhead Tricep Extension 2×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + flat bench; dumbbells + bench; dumbbells; pull-up bar; bands; bands + door anchor.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 30 | D | Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Lat Pulldown 2 | 27 |
| 30 | 31 / 30 | A | Dumbbell Floor Press 3 · Dumbbell Bent-Over Row 4 · Dumbbell Shoulder Press 2 | 30 |
| 45 | 46 / 45 | D | Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Shoulder Press 2 · Band Lat Pulldown 2 · Band Triceps Extension 2 | 43 |
| 45 | 46 / 45 | A | Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 4 · Dumbbell Shoulder Press 2 · Bicep Curl 2 · Triceps Kickback 2 | 44 |
| 60 | 60 / 61 | D | Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Band Pull-Apart 3 · Bicep Curl 2 · Band Triceps Extension 2 | 60 |
| 60 | 60 / 61 | A | Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 4 · Dumbbell Shoulder Press 3 · Rear Delt Fly 3 · Bicep Curl 3 · Triceps Kickback 3 | 59 |
| 90 | 86 / 88 | D | Dumbbell Press 5 · Chest-Supported Dumbbell Row 5 · Dumbbell Shoulder Press 3 · Band Lat Pulldown 3 · Band Pull-Apart 3 · Bicep Curl 3 · Band Triceps Extension 3 · Plank 3 · Incline Dumbbell Press 3 | 84 |
| 90 | 86 / 88 | A | Dumbbell Floor Press 5 · Dumbbell Bent-Over Row 5 · Dumbbell Shoulder Press 3 · Rear Delt Fly 3 · Bicep Curl 3 · Triceps Kickback 3 · Plank 3 · Push-Up 3 · Lateral Raise 3 | 86 |

### Lower A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10, 180s | Dumbbell Squat | 10–15 | 120s | close |  | Goblet Squat 10–15 |  |
| 2 | Romanian Deadlift 4×6–10, 120s | Dumbbell Romanian Deadlift | 8–12 | 120s | close |  |  |  |
| 3 | Reverse Lunge 3×8–12, 90s | Reverse Lunge (each side) | 8–12 | 90s | same |  |  |  |
| 4 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close | Hamstring Walkout |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 5 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Dumbbell Squat (+2, max 5 total) |
| 6 | Standing Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |
| 7 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Hip Thrust 3×10–15, 90s | Dumbbell Hip Thrust | 10–15 | 90s | close | Single-Leg Glute Bridge | Glute Bridge 12–20 |  |
| +2 | Seated Calf Raise 3×12–20, 60s | Single-Leg Dumbbell Calf Raise (each side) | 10–15 | 60s | related |  |  |  |
| +3 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; dumbbells + flat bench; pull-up bar.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 31 | D | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Slider Leg Curl 2 · Dead Bug 2 | 30 |
| 30 | 30 / 31 | A | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Dead Bug 2 | 26 |
| 45 | 47 / 44 | D | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Reverse Lunge 2 · Slider Leg Curl 2 · Dead Bug 3 | 42 |
| 45 | 47 / 44 | A | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Reverse Lunge 2 · Hamstring Walkout 2 · Dead Bug 3 | 43 |
| 60 | 61 / 61 | D | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 54 |
| 60 | 61 / 61 | A | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Hamstring Walkout 3 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 56 |
| 90 | 85 / 88 | D | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Slider Leg Curl 4 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Dumbbell Hip Thrust 3 · Single-Leg Dumbbell Calf Raise 2 | 89 |
| 90 | 85 / 88 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Reverse Lunge 3 · Hamstring Walkout 4 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 2 | 89 |

### Upper B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Incline Dumbbell Press 4×6–10, 150s | Incline Dumbbell Press | 8–12 | 150s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 2 | Seated Cable Row 4×8–12, 90s | Chest-Supported Dumbbell Row | 8–12 | 90s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| 3 | Lat Pulldown 3×6–10, 90s | Chin-Up | 5–10 | 90s | close | Band Lat Pulldown, Band-Assisted Chin-Up, Negative Chin-Up | Band-Assisted Chin-Up 5–10 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Bent-Over Row |
| 4 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 5 | Hammer Curl 3×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| 6 | Overhead Tricep Extension 3×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| 7 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Cable Fly 3×12–15, 60s | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Incline Dumbbell Press (+2, max 5 total) |
| +2 | Face Pull 3×15–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| +3 | Straight-Arm Pulldown 2×12–15, 60s | Dumbbell Pullover | 12–15 | 60s | close | Floor Dumbbell Pullover |  | sets move to Chest-Supported Dumbbell Row (+2, max 5 total) |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + bench; pull-up bar; dumbbells; dumbbells + flat bench; bands.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 30 | D | Incline Dumbbell Press 3 · Chest-Supported Dumbbell Row 3 · Band Lat Pulldown 2 · Lateral Raise 2 | 30 |
| 30 | 30 / 30 | A | Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 4 · Lateral Raise 2 | 30 |
| 45 | 46 / 47 | D | Incline Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Band Lat Pulldown 3 · Lateral Raise 2 · Overhead Tricep Extension 2 | 42 |
| 45 | 46 / 47 | A | Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 4 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 | 45 |
| 60 | 57 / 58 | D | Incline Dumbbell Press 4 · Chest-Supported Dumbbell Row 4 · Band Lat Pulldown 3 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 | 60 |
| 60 | 57 / 58 | A | Dumbbell Floor Press 4 · Dumbbell Bent-Over Row 5 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 | 54 |
| 90 | 80 / 83 | D | Incline Dumbbell Press 5 · Chest-Supported Dumbbell Row 4 · Band Lat Pulldown 4 · Lateral Raise 3 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 · Dumbbell Fly 3 · Band Pull-Apart 3 · Dumbbell Pullover 2 | 83 |
| 90 | 80 / 83 | A | Dumbbell Floor Press 5 · Dumbbell Bent-Over Row 5 · Lateral Raise 4 · Hammer Curl 3 · Overhead Tricep Extension 3 · Plank 3 · Rear Delt Fly 3 · Floor Dumbbell Pullover 2 | 71 |

### Lower B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Leg Press 4×6–10, 120s | Goblet Squat | 10–15 | 120s | close |  |  |  |
| 2 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 3 | Bulgarian Split Squat 3×8–10, 120s | Bulgarian Split Squat (each side) | 8–12 | 90s | same | Walking Lunge |  |  |
| 4 | Hip Thrust 3×10–15, 90s | Dumbbell Hip Thrust | 10–15 | 90s | close | Single-Leg Glute Bridge | Glute Bridge 12–20 |  |
| 5 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close | Hamstring Walkout |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 6 | Seated Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | related | Single-Leg Dumbbell Calf Raise |  |  |
| 7 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Goblet Squat (+2, max 5 total) |
| +2 | Standing Calf Raise 2×12–20, 60s | Single-Leg Dumbbell Calf Raise (each side) | 10–15 | 60s | close |  |  |  |
| +3 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + flat bench or dumbbells + step; dumbbells + flat bench; sliders; pull-up bar; bands + door anchor + flat bench or bands + door anchor + sturdy_chair.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 32 / 30 | D | Goblet Squat 3 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 2 · Standing Dumbbell Calf Raise 2 | 30 |
| 30 | 32 / 30 | A | Goblet Squat 3 · Dumbbell Romanian Deadlift 3 · Walking Lunge 2 · Standing Dumbbell Calf Raise 2 | 29 |
| 45 | 46 / 45 | D | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 2 · Dumbbell Hip Thrust 2 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 | 42 |
| 45 | 46 / 45 | A | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Walking Lunge 2 · Single-Leg Glute Bridge 2 · Hamstring Walkout 2 · Standing Dumbbell Calf Raise 2 | 44 |
| 60 | 56 / 61 | D | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Dumbbell Hip Thrust 3 · Slider Leg Curl 3 · Standing Dumbbell Calf Raise 4 | 55 |
| 60 | 56 / 61 | A | Goblet Squat 4 · Dumbbell Romanian Deadlift 3 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Hamstring Walkout 3 · Standing Dumbbell Calf Raise 4 | 56 |
| 90 | 77 / 85 | D | Goblet Squat 5 · Dumbbell Romanian Deadlift 4 · Bulgarian Split Squat 3 · Dumbbell Hip Thrust 3 · Slider Leg Curl 3 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Band Leg Extension 3 · Single-Leg Dumbbell Calf Raise 2 | 84 |
| 90 | 77 / 85 | A | Goblet Squat 5 · Dumbbell Romanian Deadlift 4 · Walking Lunge 3 · Single-Leg Glute Bridge 3 · Hamstring Walkout 3 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Single-Leg Dumbbell Calf Raise 2 · Dead Bug 3 | 83 |

### Push A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Bench Press 4×5–10, 180s | Dumbbell Press | 8–12 | 150s | close | Dumbbell Floor Press |  |  |
| 2 | Overhead Press 3×6–10, 120s | Dumbbell Shoulder Press | 8–12 | 120s | close |  |  |  |
| 3 | Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | same |  |  |  |
| 4 | Cable Fly 3×12–15, 60s | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Dumbbell Press (+2, max 5 total) |
| 5 | Tricep Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | close | Triceps Kickback |  |  |
| 6 | Overhead Tricep Extension 2×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | same |  |  |  |
| 7 | Plank 3×30–60 s, 60s | Plank | 30–60 s | 60s | same |  |  |  |
| +1 | Incline Dumbbell Press 3×8–12, 90s | Incline Dumbbell Press | 8–12 | 90s | same | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| +2 | Dumbbell Shoulder Press 2×8–12, 90s | Arnold Press | 8–12 | 90s | close |  |  |  |
| +3 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + flat bench; dumbbells; bands + door anchor; dumbbells + bench.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 30 | D | Dumbbell Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Band Triceps Extension 2 | 30 |
| 30 | 30 / 30 | A | Dumbbell Floor Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 | 25 |
| 45 | 47 / 44 | D | Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Dumbbell Fly 3 · Band Triceps Extension 3 | 44 |
| 45 | 47 / 44 | A | Dumbbell Floor Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 | 45 |
| 60 | 54 / 56 | D | Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 · Plank 3 | 55 |
| 60 | 54 / 56 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 · Plank 3 | 55 |
| 90 | 90 / 91 | D | Dumbbell Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Dumbbell Fly 3 · Band Triceps Extension 3 · Overhead Tricep Extension 3 · Plank 3 · Incline Dumbbell Press 3 · Arnold Press 2 · Brisk Walk 1 | 90 |
| 90 | 90 / 91 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Triceps Kickback 3 · Overhead Tricep Extension 3 · Plank 3 · Push-Up 3 · Arnold Press 2 · Brisk Walk 1 | 88 |

### Pull A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Lat Pulldown 4×5–10, 120s | Chin-Up | 5–10 | 120s | close | Band Lat Pulldown, Band-Assisted Chin-Up, Negative Chin-Up | Band-Assisted Chin-Up 5–10 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Bent-Over Row |
| 2 | Barbell Row 4×6–10, 120s | Chest-Supported Dumbbell Row | 8–12 | 120s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| 3 | Face Pull 3×15–20, 60s | Band Pull-Apart | 15–20 | 60s | related | Rear Delt Fly |  |  |
| 4 | Straight-Arm Pulldown 3×12–15, 60s | Dumbbell Pullover | 12–15 | 60s | close | Floor Dumbbell Pullover |  | sets move to Chest-Supported Dumbbell Row (+2, max 5 total) |
| 5 | Barbell Curl 3×8–12, 60s | Bicep Curl | 8–12 | 60s | direct |  |  |  |
| 6 | Hammer Curl 2×10–15, 60s | Hammer Curl | 10–15 | 60s | same |  |  |  |
| 7 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Seated Cable Row 3×8–12, 90s | Band Row | 10–15 | 90s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| +2 | Bicep Curl 2×12–15, 60s | Incline Dumbbell Curl | 10–12 | 60s | close | Bicep Curl, Concentration Curl, Hammer Curl |  |  |
| +3 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: pull-up bar; dumbbells + bench; bands; dumbbells + flat bench; dumbbells; bands + door anchor.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 30 | D | Band Lat Pulldown 3 · Chest-Supported Dumbbell Row 3 · Band Pull-Apart 2 · Bicep Curl 2 | 29 |
| 30 | 30 / 30 | A | Dumbbell Bent-Over Row 4 · Rear Delt Fly 2 · Floor Dumbbell Pullover 2 · Bicep Curl 3 | 29 |
| 45 | 47 / 44 | D | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Band Pull-Apart 3 · Dumbbell Pullover 2 · Bicep Curl 3 | 44 |
| 45 | 47 / 44 | A | Dumbbell Bent-Over Row 4 · Rear Delt Fly 3 · Floor Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 2 · Lying Leg Raise 3 | 44 |
| 60 | 53 / 55 | D | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Band Pull-Apart 3 · Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 2 · Lying Leg Raise 3 | 57 |
| 60 | 53 / 55 | A | Dumbbell Bent-Over Row 5 · Rear Delt Fly 3 · Floor Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 2 · Lying Leg Raise 3 · Dumbbell Row 3 | 57 |
| 90 | 87 / 89 | D | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 5 · Band Pull-Apart 4 · Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 3 · Lying Leg Raise 3 · Band Row 3 · Incline Dumbbell Curl 2 · Brisk Walk 1 | 89 |
| 90 | 87 / 89 | A | Dumbbell Bent-Over Row 5 · Rear Delt Fly 4 · Floor Dumbbell Pullover 3 · Bicep Curl 3 · Hammer Curl 3 · Lying Leg Raise 3 · Dumbbell Row 3 · Concentration Curl 2 · Brisk Walk 1 | 85 |

### Legs A

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Barbell Back Squat 4×5–10, 180s | Dumbbell Squat | 10–15 | 120s | close |  | Goblet Squat 10–15 |  |
| 2 | Romanian Deadlift 3×8–12, 90s | Dumbbell Romanian Deadlift | 8–12 | 90s | close |  |  |  |
| 3 | Bulgarian Split Squat 3×8–10, 120s | Bulgarian Split Squat (each side) | 8–12 | 90s | same | Walking Lunge |  |  |
| 4 | Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close | Hamstring Walkout |  | sets move to Dumbbell Romanian Deadlift (+2, max 5 total); else skipped |
| 5 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Dumbbell Squat (+2, max 5 total) |
| 6 | Standing Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | direct |  |  |  |
| 7 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |
| +1 | Hip Thrust 3×10–15, 90s | Dumbbell Hip Thrust | 10–15 | 90s | close | Single-Leg Glute Bridge | Glute Bridge 12–20 |  |
| +2 | Seated Calf Raise 3×12–20, 60s | Single-Leg Dumbbell Calf Raise (each side) | 10–15 | 60s | related |  |  |  |
| +3 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + flat bench or dumbbells + step; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; dumbbells + flat bench; pull-up bar.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 28 | D | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 2 · Slider Leg Curl 2 · Dead Bug 2 | 26 |
| 30 | 31 / 28 | A | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 2 · Hamstring Walkout 2 · Dead Bug 2 | 27 |
| 45 | 46 / 45 | D | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 2 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 43 |
| 45 | 46 / 45 | A | Dumbbell Squat 3 · Dumbbell Romanian Deadlift 3 · Walking Lunge 2 · Hamstring Walkout 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 43 |
| 60 | 58 / 61 | D | Dumbbell Squat 4 · Dumbbell Romanian Deadlift 3 · Bulgarian Split Squat 3 · Slider Leg Curl 3 · Band Leg Extension 2 · Standing Dumbbell Calf Raise 2 · Dead Bug 3 | 59 |
| 60 | 58 / 61 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 3 · Walking Lunge 3 · Hamstring Walkout 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 | 58 |
| 90 | 83 / 85 | D | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Bulgarian Split Squat 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Dumbbell Hip Thrust 3 · Single-Leg Dumbbell Calf Raise 3 | 89 |
| 90 | 83 / 85 | A | Dumbbell Squat 5 · Dumbbell Romanian Deadlift 4 · Walking Lunge 3 · Hamstring Walkout 3 · Standing Dumbbell Calf Raise 4 · Dead Bug 3 · Single-Leg Glute Bridge 3 · Single-Leg Dumbbell Calf Raise 3 · Lying Leg Raise 3 | 86 |

### Push B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Incline Bench Press 4×6–10, 150s | Incline Dumbbell Press | 8–12 | 150s | direct | Dumbbell Press, Dumbbell Floor Press, Push-Up |  |  |
| 2 | Machine Shoulder Press 3×8–12, 90s | Dumbbell Shoulder Press | 8–12 | 90s | direct |  |  |  |
| 3 | Pec Deck 3×10–15, 60s | Dumbbell Fly | 10–15 | 60s | direct |  |  | sets move to Incline Dumbbell Press (+2, max 5 total) |
| 4 | Cable Lateral Raise 3×12–20, 60s | Lateral Raise | 12–20 | 60s | close |  |  |  |
| 5 | Rope Pushdown 3×10–15, 60s | Band Triceps Extension | 10–15 | 60s | close | Triceps Kickback |  |  |
| 6 | Overhead Cable Triceps Extension 2×10–15, 60s | Overhead Tricep Extension | 10–15 | 60s | close |  |  |  |
| 7 | Cable Crunch 3×10–15, 60s | Crunches | 12–20 | 60s | close |  |  |  |
| +1 | Close-Grip Bench Press 3×8–12, 90s | Close-Grip Push-Up | 8–15 | 90s | close |  | Knee Push-Up 8–15 |  |
| +2 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells + bench; dumbbells; dumbbells + flat bench; bands + door anchor.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 31 / 31 | D | Incline Dumbbell Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 · Band Triceps Extension 2 | 29 |
| 30 | 31 / 31 | A | Dumbbell Floor Press 3 · Dumbbell Shoulder Press 3 · Lateral Raise 2 | 24 |
| 45 | 45 / 46 | D | Incline Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Dumbbell Fly 3 · Lateral Raise 3 · Band Triceps Extension 3 | 43 |
| 45 | 45 / 46 | A | Dumbbell Floor Press 4 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 | 44 |
| 60 | 54 / 57 | D | Incline Dumbbell Press 4 · Dumbbell Shoulder Press 3 · Dumbbell Fly 3 · Lateral Raise 3 · Band Triceps Extension 3 · Overhead Tricep Extension 2 · Crunches 3 | 55 |
| 60 | 54 / 57 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 3 · Triceps Kickback 3 · Overhead Tricep Extension 2 · Crunches 3 | 55 |
| 90 | 83 / 91 | D | Incline Dumbbell Press 5 · Dumbbell Shoulder Press 3 · Dumbbell Fly 4 · Lateral Raise 4 · Band Triceps Extension 3 · Overhead Tricep Extension 3 · Crunches 3 · Close-Grip Push-Up 3 · Brisk Walk 1 | 88 |
| 90 | 83 / 91 | A | Dumbbell Floor Press 5 · Dumbbell Shoulder Press 3 · Lateral Raise 4 · Triceps Kickback 3 · Overhead Tricep Extension 3 · Crunches 3 · Close-Grip Push-Up 3 · Brisk Walk 1 | 83 |

### Pull B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Neutral-Grip Lat Pulldown 4×8–12, 120s | Chin-Up | 6–10 | 120s | close | Band Lat Pulldown, Band-Assisted Chin-Up, Negative Chin-Up | Band-Assisted Chin-Up 5–10 (never the written exercise) | sets move to Chest-Supported Dumbbell Row (+2, max 5 total); else Dumbbell Bent-Over Row |
| 2 | Chest-Supported Row 4×8–12, 120s | Chest-Supported Dumbbell Row | 8–12 | 120s | direct | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| 3 | Single-Arm Cable Row 3×10–12, 60s | Dumbbell Row (each side) | 10–12 | 60s | close | Dumbbell Bent-Over Row |  |  |
| 4 | Reverse Pec Deck 3×12–20, 60s | Rear Delt Fly | 12–20 | 60s | close | Band Pull-Apart |  |  |
| 5 | Incline Dumbbell Curl 3×10–12, 60s | Incline Dumbbell Curl | 10–12 | 60s | same | Bicep Curl, Concentration Curl, Hammer Curl |  |  |
| 6 | Cable Curl 2×12–15, 60s | Band Bicep Curl | 12–15 | 60s | close | Bicep Curl, Concentration Curl, Hammer Curl |  | sets move to Incline Dumbbell Curl (+2, max 5 total) |
| 7 | Hanging Leg Raise 3×8–12, 60s | Hanging Knee Raise | 10–15 | 60s | close | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Dumbbell Row 3×8–12, 90s | Band Row | 10–15 | 90s | close | Dumbbell Bent-Over Row, Dumbbell Row |  |  |
| +2 | Incline Treadmill Walk 1×10–15 min, — | Brisk Walk | 10–15 min | 90s | close |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: pull-up bar; dumbbells + bench; dumbbells; bands; bands + door anchor.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 30 / 31 | D | Band Lat Pulldown 3 · Chest-Supported Dumbbell Row 3 · Rear Delt Fly 2 · Incline Dumbbell Curl 2 | 29 |
| 30 | 30 / 31 | A | Dumbbell Bent-Over Row 4 · Dumbbell Row 2 · Rear Delt Fly 2 · Bicep Curl 2 | 29 |
| 45 | 47 / 45 | D | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Row 2 · Rear Delt Fly 2 · Incline Dumbbell Curl 3 | 44 |
| 45 | 47 / 45 | A | Dumbbell Bent-Over Row 4 · Dumbbell Row 3 · Rear Delt Fly 3 · Bicep Curl 3 · Concentration Curl 2 | 43 |
| 60 | 53 / 58 | D | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 4 · Dumbbell Row 3 · Rear Delt Fly 3 · Incline Dumbbell Curl 3 · Band Bicep Curl 2 · Lying Leg Raise 3 | 60 |
| 60 | 53 / 58 | A | Dumbbell Bent-Over Row 5 · Dumbbell Row 3 · Rear Delt Fly 3 · Bicep Curl 3 · Concentration Curl 2 · Lying Leg Raise 3 | 53 |
| 90 | 83 / 91 | D | Band Lat Pulldown 4 · Chest-Supported Dumbbell Row 5 · Dumbbell Row 3 · Rear Delt Fly 4 · Incline Dumbbell Curl 3 · Band Bicep Curl 3 · Lying Leg Raise 3 · Band Row 3 · Brisk Walk 1 | 90 |
| 90 | 83 / 91 | A | Dumbbell Bent-Over Row 5 · Dumbbell Row 3 · Rear Delt Fly 4 · Bicep Curl 3 · Concentration Curl 3 · Lying Leg Raise 3 · Brisk Walk 1 | 75 |

### Legs B

| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Hack Squat 4×8–12, 150s | Goblet Squat | 10–15 | 120s | direct |  |  |  |
| 2 | Hip Thrust 4×8–12, 120s | Dumbbell Hip Thrust | 10–15 | 120s | close | Single-Leg Glute Bridge | Glute Bridge 12–20 |  |
| 3 | Walking Lunge 3×10–12, 90s | Walking Lunge (each side) | 10–12 | 60s | same |  |  |  |
| 4 | Seated Leg Curl 3×10–15, 60s | Slider Leg Curl | 8–12 | 60s | close | Hamstring Walkout |  | skipped: No sliders (or a towel on a smooth floor): the hamstring curl is skipped in this session. |
| 5 | Leg Extension 3×12–15, 60s | Band Leg Extension (each side) | 12–20 | 60s | close |  |  | sets move to Goblet Squat (+2, max 5 total) |
| 6 | Seated Calf Raise 4×12–20, 60s | Standing Dumbbell Calf Raise | 12–20 | 60s | related | Single-Leg Dumbbell Calf Raise |  |  |
| 7 | Hanging Knee Raise 3×10–15, 60s | Hanging Knee Raise | 10–15 | 60s | same | Lying Leg Raise | Lying Leg Raise 10–15 |  |
| +1 | Leg Press 3×10–15, 120s | Dumbbell Squat | 10–15 | 120s | close |  |  |  |
| +2 | Dead Bug 3×10–15, 60s | Dead Bug | 10–15 | 60s | same |  |  |  |

Rows marked + are added only at longer lengths. Written equipment: dumbbells; dumbbells + flat bench; sliders; bands + door anchor + flat bench or bands + door anchor + sturdy_chair; pull-up bar.

Full-body examples use the three-day frequency; see the short-week correction for two-day examples.

| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |
|---|---|---|---|---|
| 30 | 32 / 31 | D | Goblet Squat 3 · Dumbbell Hip Thrust 3 · Walking Lunge 2 · Slider Leg Curl 2 | 30 |
| 30 | 32 / 31 | A | Goblet Squat 3 · Single-Leg Glute Bridge 3 · Hamstring Walkout 2 | 27 |
| 45 | 46 / 45 | D | Goblet Squat 4 · Dumbbell Hip Thrust 4 · Walking Lunge 3 · Slider Leg Curl 2 · Standing Dumbbell Calf Raise 2 | 43 |
| 45 | 46 / 45 | A | Goblet Squat 4 · Single-Leg Glute Bridge 4 · Walking Lunge 2 · Hamstring Walkout 2 · Standing Dumbbell Calf Raise 2 | 43 |
| 60 | 59 / 58 | D | Goblet Squat 4 · Dumbbell Hip Thrust 4 · Walking Lunge 3 · Slider Leg Curl 3 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 2 | 57 |
| 60 | 59 / 58 | A | Goblet Squat 4 · Single-Leg Glute Bridge 4 · Walking Lunge 3 · Hamstring Walkout 3 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 | 59 |
| 90 | 83 / 86 | D | Goblet Squat 5 · Dumbbell Hip Thrust 4 · Walking Lunge 3 · Slider Leg Curl 4 · Band Leg Extension 3 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Dumbbell Squat 3 · Dead Bug 3 | 89 |
| 90 | 83 / 86 | A | Goblet Squat 5 · Single-Leg Glute Bridge 4 · Walking Lunge 4 · Hamstring Walkout 4 · Standing Dumbbell Calf Raise 4 · Lying Leg Raise 3 · Dumbbell Squat 3 · Dead Bug 3 | 83 |

## 7. Weekly volume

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
| Chest | 4 / 0 → 4 | 4 / 0 → 4 | 7 / 0 → 7 (175%) | 7 / 0 → 7 (175%) | 7 / 0 → 7 (175%) | 7 / 0 → 7 (175%) |
| Back | 10 / 0 → 10 | 10 / 0 → 10 | 7 / 0 → 7 (70% ⚑) | 7 / 0 → 7 (70% ⚑) | 7 / 0 → 7 (70% ⚑) | 7 / 0 → 7 (70% ⚑) |
| Shoulders | 6 / 0 → 6 | 6 / 0 → 6 | 5 / 0 → 5 (83%) | 5 / 0 → 5 (83%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) |
| Biceps | 3 / 10 → 8 | 3 / 10 → 8 | 2 / 7 → 5.5 (69% ⚑) | 2 / 7 → 5.5 (69% ⚑) | 2 / 7 → 5.5 (69% ⚑) | 2 / 7 → 5.5 (69% ⚑) |
| Triceps | 3 / 7 → 6.5 | 3 / 7 → 6.5 | 3 / 10 → 8 (123%) | 3 / 10 → 8 (123%) | 2 / 10 → 7 (108%) | 2 / 10 → 7 (108%) |
| Quads | 7 / 0 → 7 | 7 / 0 → 7 | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) |
| Hamstrings | 6 / 0 → 6 | 6 / 0 → 6 | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) |
| Glutes | 0 / 13 → 6.5 | 0 / 13 → 6.5 | 0 / 13 → 6.5 (100%) | 0 / 13 → 6.5 (100%) | 0 / 13 → 6.5 (100%) | 0 / 13 → 6.5 (100%) |
| Calves | 0 / 0 → 0 | 0 / 0 → 0 | 2 / 0 → 2 (100%) | 2 / 0 → 2 (100%) | 2 / 0 → 2 (100%) | 2 / 0 → 2 (100%) |
| Core | 3 / 0 → 3 | 3 / 0 → 3 | 2 / 0 → 2 (67% ⚑) | 2 / 0 → 2 (67% ⚑) | 2 / 0 → 2 (67% ⚑) | 2 / 0 → 2 (67% ⚑) |

**3 days × 60 min** (full_a, full_b, full_c). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 7 / 0 → 7 | 7 / 0 → 7 | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) | 7 / 0 → 7 (100%) |
| Back | 16 / 3 → 17.5 | 13 / 3 → 14.5 | 12 / 3 → 13.5 (93%) | 12 / 3 → 13.5 (93%) | 13 / 3 → 14.5 (100%) | 13 / 3 → 14.5 (100%) |
| Shoulders | 9 / 0 → 9 | 9 / 0 → 9 | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) |
| Biceps | 3 / 16 → 11 | 3 / 13 → 9.5 | 2 / 12 → 8 (84%) | 2 / 12 → 8 (84%) | 2 / 13 → 8.5 (89%) | 2 / 13 → 8.5 (89%) |
| Triceps | 3 / 10 → 8 | 3 / 10 → 8 | 3 / 10 → 8 (100%) | 3 / 10 → 8 (100%) | 2 / 10 → 7 (88%) | 2 / 10 → 7 (88%) |
| Quads | 10 / 0 → 10 | 10 / 0 → 10 | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) | 10 / 0 → 10 (100%) |
| Hamstrings | 12 / 0 → 12 | 12 / 0 → 12 | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) |
| Glutes | 0 / 19 → 9.5 | 0 / 19 → 9.5 | 0 / 22 → 11 (116%) | 0 / 22 → 11 (116%) | 0 / 22 → 11 (116%) | 0 / 22 → 11 (116%) |
| Calves | 0 / 0 → 0 | 0 / 0 → 0 | 2 / 0 → 2 (100%) | 2 / 0 → 2 (100%) | 2 / 0 → 2 (100%) | 2 / 0 → 2 (100%) |
| Core | 3 / 3 → 4.5 | 3 / 3 → 4.5 | 3 / 3 → 4.5 (100%) | 3 / 3 → 4.5 (100%) | 3 / 3 → 4.5 (100%) | 3 / 3 → 4.5 (100%) |

**4 days × 60 min** (upper_a, lower_a, upper_b, lower_b). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 8 / 0 → 8 | 8 / 0 → 8 | 8 / 0 → 8 (100%) | 8 / 0 → 8 (100%) | 8 / 0 → 8 (100%) | 8 / 0 → 8 (100%) |
| Back | 14 / 3 → 15.5 | 14 / 3 → 15.5 | 14 / 3 → 15.5 (100%) | 14 / 3 → 15.5 (100%) | 9 / 3 → 10.5 (68% ⚑) | 9 / 3 → 10.5 (68% ⚑) |
| Shoulders | 9 / 0 → 9 | 9 / 0 → 9 | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) | 9 / 0 → 9 (100%) |
| Biceps | 6 / 14 → 13 | 6 / 14 → 13 | 5 / 14 → 12 (92%) | 5 / 14 → 12 (92%) | 6 / 9 → 10.5 (81%) | 6 / 9 → 10.5 (81%) |
| Triceps | 6 / 11 → 11.5 | 6 / 11 → 11.5 | 5 / 11 → 10.5 (91%) | 5 / 11 → 10.5 (91%) | 6 / 11 → 11.5 (100%) | 6 / 11 → 11.5 (100%) |
| Quads | 17 / 0 → 17 | 16 / 0 → 16 | 14 / 0 → 14 (88%) | 14 / 0 → 14 (88%) | 14 / 0 → 14 (88%) | 14 / 0 → 14 (88%) |
| Hamstrings | 13 / 0 → 13 | 13 / 0 → 13 | 12 / 3 → 13.5 (104%) | 12 / 3 → 13.5 (104%) | 13 / 3 → 14.5 (112%) | 13 / 3 → 14.5 (112%) |
| Glutes | 3 / 21 → 13.5 | 3 / 21 → 13.5 | 3 / 26 → 16 (119%) | 3 / 26 → 16 (119%) | 3 / 27 → 16.5 (122%) | 3 / 27 → 16.5 (122%) |
| Calves | 8 / 0 → 8 | 6 / 0 → 6 | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) |
| Core | 9 / 0 → 9 | 9 / 0 → 9 | 6 / 0 → 6 (67% ⚑) | 6 / 0 → 6 (67% ⚑) | 6 / 0 → 6 (67% ⚑) | 6 / 3 → 7.5 (83%) |

**5 days × 60 min** (push_a, pull_a, legs_a, upper_b, lower_b). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 11 / 0 → 11 | 11 / 0 → 11 | 11 / 3 → 12.5 (114%) | 11 / 3 → 12.5 (114%) | 11 / 3 → 12.5 (114%) | 9 / 3 → 10.5 (95%) |
| Back | 18 / 3 → 19.5 | 18 / 3 → 19.5 | 18 / 3 → 19.5 (100%) | 18 / 3 → 19.5 (100%) | 16 / 3 → 17.5 (90%) | 16 / 3 → 17.5 (90%) |
| Shoulders | 12 / 0 → 12 | 12 / 0 → 12 | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) | 12 / 0 → 12 (100%) |
| Biceps | 8 / 15 → 15.5 | 8 / 15 → 15.5 | 8 / 15 → 15.5 (100%) | 8 / 15 → 15.5 (100%) | 8 / 13 → 14.5 (94%) | 8 / 13 → 14.5 (94%) |
| Triceps | 8 / 11 → 13.5 | 8 / 11 → 13.5 | 8 / 11 → 13.5 (100%) | 8 / 11 → 13.5 (100%) | 8 / 11 → 13.5 (100%) | 8 / 12 → 14 (104%) |
| Quads | 17 / 0 → 17 | 17 / 0 → 17 | 16 / 0 → 16 (94%) | 16 / 0 → 16 (94%) | 15 / 0 → 15 (88%) | 15 / 0 → 15 (88%) |
| Hamstrings | 12 / 0 → 12 | 12 / 0 → 12 | 12 / 3 → 13.5 (113%) | 12 / 3 → 13.5 (113%) | 12 / 3 → 13.5 (113%) | 12 / 3 → 13.5 (113%) |
| Glutes | 3 / 20 → 13 | 3 / 20 → 13 | 3 / 26 → 16 (123%) | 3 / 26 → 16 (123%) | 3 / 27 → 16.5 (127%) | 3 / 27 → 16.5 (127%) |
| Calves | 8 / 0 → 8 | 6 / 0 → 6 | 6 / 0 → 6 (100%) | 6 / 0 → 6 (100%) | 8 / 0 → 8 (133%) | 8 / 0 → 8 (133%) |
| Core | 15 / 0 → 15 | 15 / 0 → 15 | 12 / 0 → 12 (80%) | 12 / 0 → 12 (80%) | 12 / 0 → 12 (80%) | 12 / 3 → 13.5 (90%) |

**6 days × 60 min** (push_a, pull_a, legs_a, push_b, pull_b, legs_b). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.

| Muscle | Gym prescribed (live) | Gym, same estimate | D Fully equipped home | C Reference kit | B Dumbbells + bench | A Dumbbells only |
|---|---|---|---|---|---|---|
| Chest | 15 / 0 → 15 | 14 / 0 → 14 | 14 / 3 → 15.5 (111%) | 14 / 3 → 15.5 (111%) | 14 / 3 → 15.5 (111%) | 10 / 3 → 11.5 (82%) |
| Back | 22 / 6 → 25 | 22 / 6 → 25 | 22 / 6 → 25 (100%) | 22 / 6 → 25 (100%) | 22 / 6 → 25 (100%) | 19 / 6 → 22 (88%) |
| Shoulders | 18 / 0 → 18 | 18 / 0 → 18 | 18 / 0 → 18 (100%) | 18 / 0 → 18 (100%) | 18 / 0 → 18 (100%) | 18 / 0 → 18 (100%) |
| Biceps | 10 / 19 → 19.5 | 10 / 19 → 19.5 | 10 / 19 → 19.5 (100%) | 10 / 19 → 19.5 (100%) | 10 / 19 → 19.5 (100%) | 10 / 16 → 18 (92%) |
| Triceps | 10 / 15 → 17.5 | 10 / 14 → 17 | 10 / 14 → 17 (100%) | 10 / 14 → 17 (100%) | 10 / 14 → 17 (100%) | 10 / 16 → 18 (106%) |
| Quads | 20 / 0 → 20 | 20 / 0 → 20 | 19 / 0 → 19 (95%) | 19 / 0 → 19 (95%) | 15 / 0 → 15 (75% ⚑) | 15 / 0 → 15 (75% ⚑) |
| Hamstrings | 9 / 0 → 9 | 9 / 0 → 9 | 9 / 4 → 11 (122%) | 9 / 4 → 11 (122%) | 9 / 4 → 11 (122%) | 9 / 4 → 11 (122%) |
| Glutes | 4 / 17 → 12.5 | 4 / 17 → 12.5 | 4 / 23 → 15.5 (124%) | 4 / 23 → 15.5 (124%) | 4 / 24 → 16 (128%) | 4 / 24 → 16 (128%) |
| Calves | 8 / 0 → 8 | 6 / 0 → 6 | 4 / 0 → 4 (67% ⚑) | 4 / 0 → 4 (67% ⚑) | 8 / 0 → 8 (133%) | 8 / 0 → 8 (133%) |
| Core | 18 / 0 → 18 | 15 / 0 → 15 | 15 / 0 → 15 (100%) | 15 / 0 → 15 (100%) | 18 / 0 → 18 (120%) | 18 / 4 → 20 (133%) |

## 8. Beginner suitability

No beginner week contains an ability-gated exercise. Beginner options are direct or close
replacements (tested). These intermediate-rated exercises reach beginner weeks; all are load-scalable
(start with bodyweight or light dumbbells) except where noted:

| Exercise | Beginner sessions in the matrix |
|---|---|
| Dumbbell Bent-Over Row | 3360 |
| Bulgarian Split Squat | 2304 |
| Incline Dumbbell Press | 1536 |
| Walking Lunge | 1152 |
| Dumbbell Row | 732 |
| Single-Leg Dumbbell Calf Raise | 640 |
| Arnold Press | 256 |

The first two weeks also use the starting-volume ramp (all 5,120 ramp weeks pass).

## 9. Review triggers, explained

| Trigger | Weeks | Lowest share | Day × length cells | Combinations |
|---|---|---|---|---|
| coverage vertical_pull | 2880 | — | 2×30, 2×45, 2×60, 2×90, 3×30, 3×45, 3×60, 3×90, 4×30, 4×45, 4×60, 4×90, 5×30, 5×45, 5×60, 5×90, 6×30, 6×45, 6×60, 6×90 | 72 |
| volume Back | 2162 | 62% | 2×30, 2×60, 2×90, 3×45, 3×90, 4×30, 4×45, 4×60, 4×90, 5×30, 5×45, 5×90, 6×45, 6×90, 3×60 | 128 |
| volume Hamstrings | 1472 | 43% | 3×45, 3×60, 3×90, 4×30, 4×45, 4×60, 4×90, 5×30, 5×45, 5×60, 5×90 | 128 |
| volume Shoulders | 1150 | 38% | 2×30, 2×45, 3×30, 3×45, 4×30, 4×60, 4×90 | 128 |
| volume Biceps | 930 | 62% | 2×30, 2×60, 4×30, 4×45, 4×90, 3×60 | 128 |
| volume Quads | 776 | 73% | 4×90, 5×90, 6×60, 6×30 | 128 |
| volume Core | 568 | 0% | 2×30, 2×45, 2×60, 4×60 | 128 |
| volume Triceps | 496 | 60% | 4×30, 5×30, 6×30 | 128 |
| excess Core week_direct | 464 | — | 5×90, 6×90 | 128 |
| volume Calves | 400 | 50% | 2×90, 3×90, 6×60 | 92 |
| recovery Shoulders session_sets | 256 | — | 3×45, 3×90 | 128 |
| volume Glutes | 252 | 77% | 3×90, 4×30 | 128 |
| volume Chest | 192 | 64% | 6×45, 6×90 | 64 |
| coverage lunge | 128 | — | 6×30 | 128 |
| coverage vertical_push | 112 | — | 4×30 | 56 |
| recovery Back back_to_back | 92 | — | 3×60 | 92 |
| excess Chest session_direct | 64 | — | 6×90 | 64 |
| excess Chest week_direct | 64 | — | 6×90 | 64 |
| recovery Chest session_sets | 64 | — | 6×90 | 64 |
| coverage core | 42 | — | 2×30 | 24 |
| recovery Biceps session_sets | 24 | — | 6×60 | 12 |

- **coverage vertical_pull.** No way to pull from overhead: no pull-up bar and no band + door anchor; or a bar but no loop band and no chin-up ability on record (since 2026-12-06 no experience level is assumed able to do a chin-up, and negatives need an ability on record). The pulldown sets move to a row (+2, at most 5 on one exercise) or become a Dumbbell Bent-Over Row, the approved last-resort restructure. **Fix:** a loop band (Band-Assisted Chin-Up) or a band + door anchor, recommended in equipment setup (Phase 6); recording the chin-up ability later unlocks negatives.
- **volume Back.** Dumbbells only (or with a bench but no bands): with no vertical pull, the pulldown sets move onto the row, and in shorter sessions those moved sets give way to the length first (approved). The Dumbbell Bent-Over Row raises the worst case from 41% to 62% of the gym, but one row slot per session cannot hold the gym's two or three pulls. **Fix:** as for vertical pull; adding sets is not the fix.
- **volume Hamstrings.** The beginner-specific authored week uses a load-scalable hinge rather than the curl or walkout, and keeps a hinge only once per session. It may therefore have fewer direct hamstring sets than the full gym comparison. The exhaustive matrix separately rejects a week with zero hamstring coverage; direct knee-flexion work is absent from the beginner version.
- **volume Shoulders.** Fixed 2026-12-05 for most cases (156 weeks → 20). The rear-delt exercise is the only direct posterior-shoulder work at home, and Upper A's trim used to cut it while curls and triceps extensions still had all their sets. The trim now takes those two arm exercises to 2 sets first; only then is the rear-delt exercise cut. Same exercises, same rest, no added volume, no new flag. Remaining: the full kit with bands at 4 days × 90 min, 12 direct sets a week against 16 (75%). Acceptable.
- **volume Biceps.** Dumbbells only at 4 days: at 30 minutes the length plan trims the second curl, and at 90 minutes the gym fills spare time with a third curl the home week has no room for. 73% or more. Acceptable in absolute terms (curls are also trained indirectly by every row).
- **volume Quads.** Dumbbells only at 4–6 days × 60–90 min: without bands the leg extension moves its sets onto the squat (+2, at most 5 on one exercise) and no other quad isolation exists. 73% or more, 16+ effective sets a week. Acceptable in absolute terms.
- **volume Core.** Beginner, 4 days × 60 min with a bench but no sliders: the dead bug is the length plan's first trim after the beginner options add time. 67%, 6 sets a week. Acceptable.
- **volume Triceps.** Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner's final review of coverage and volume): at 30 minutes the Triceps Kickback (5–6 days, both push days) and the Dumbbell Shoulder Press (4 days, Upper A) no longer fit, so triceps are trained only through the pressing. 60% of the gym week or more, every kit and level at 4–6 days × 30 min; none at 45 minutes or longer.
- **excess Core week_direct.** At 5–6 days × 90 min, when the user's kit has no stand-in for one of a leg day's machine exercises, or a quicker one, the freed minutes reach the plan's next addition, a core exercise: 21 direct core sets a week against 18 in the gym (the full home kit has no flag). Reviewed 2026-12-05 and kept: core work is low-fatigue and quick to recover from, and removing it would only leave minutes of the chosen length unused. (Excess = above 20 direct sets a week and above the gym.)
- **volume Calves.** A full-body or lower day reaches the end of its length before the plan's calf addition: the plan stops adding once a session is within 8 minutes of the chosen length, and the home session gets there sooner (heavy lifts keep up to 150 s of rest; a single-leg calf raise works each leg in turn). Relative flags do not detect a zero-calf week when the gym comparison also has none; absolute coverage needs separate review. Reviewed 2026-12-05 and kept: putting the calf raise ahead of the fourth hip-hinge set only moves the shortfall to hamstrings (232 new weeks flagged), and filling every session to its full length adds excess volume across the week. Neither was adopted; rest is not shortened. A step adds range at no time cost.
- **recovery Shoulders session_sets.** In the three-day beginner alternative, removing the middle session hinge leaves room for shoulder work: at 45 minutes the full-volume home comparison has six catalog-direct shoulder sets in one session versus five in the gym baseline. The starting ramp reduces nonessential work. This is a review signal, not proof of excess or of adequate recovery; training effort and consecutive-day scheduling still matter.
- **volume Glutes.** The separately authored beginner sessions retain one hinge instead of repeating it in a curl slot. Together with the beginner volume ramp and strict time limit, this can reduce catalog-estimated glute volume relative to the full gym comparison. Review the actual squat, lunge, hinge and bridge work across the week; the heuristic is not a measured stimulus.
- **volume Chest.** No bench at 6 days: both push days use the floor press, the fly has nothing to become (a push-up is not a fly), so its sets move onto the press. 68% or more, 9+ effective sets a week, a reasonable minimum; not chased with extra sets. **Fix if wanted:** a bench.
- **coverage lunge.** Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner's final review of coverage and volume): 6 days × 30 min, every kit: the Walking Lunge (and the Bulgarian Split Squat on Legs A) no longer fits either leg day, so the week has no lunge. Quads and glutes keep the squat and the hinge; the lunge returns at 45 minutes.
- **coverage vertical_push.** Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner's final review of coverage and volume): 4 days × 30 min, some kits: Upper A's Dumbbell Shoulder Press no longer fits, so the week has no overhead press; shoulders keep the lateral raise and the pressing. Back volume was kept instead (proposal §3).
- **recovery Back back_to_back.** 3 days × 60 min with a bench but no bands or loop band: the chin-up becomes a Dumbbell Bent-Over Row on two consecutive full-body days, so back gets 6+ direct sets on back-to-back days. The approved last-resort restructure; resolves with a loop band or band + anchor.
- **excess Chest session_direct.** Same session and same cause as above: Knee Push-Up (the beginner's close-hand version of the close-grip press) counts as 3 chest sets where the gym's close-grip press counts as triceps. The pressing itself matches the gym. Kept.
- **excess Chest week_direct.** Same cells and same cause: 23 direct chest sets a week against 20, the 3-set difference being that one beginner close-hand push-up. Kept.
- **recovery Chest session_sets.** Beginner, 6 days × 90 min with a bench: 12 chest sets on Push B against 11 in the gym. The cause is how sets are counted, not extra pressing: the gym's Close-Grip Bench Press (counted as triceps) becomes Knee Push-Up for a beginner, which the catalog counts as chest, although it is prescribed with the hands just inside shoulder width and the elbows close, which shifts the work toward the triceps. Verified 2026-12-05: in all 64 flagged weeks, counting that push-up as triceps gives 20 chest and 15 triceps sets a week and an 11-set top session, exactly the gym's numbers; no flag remains. Kept; no sets or rest changed. (Limitation recorded: the catalog gives each exercise one primary muscle, so a hand-position cue changes the work but not the count.)
- **coverage core.** Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner's final review of coverage and volume): 2–3 days × 30 min, some kits: Full B's Dead Bug no longer fits, so the week has no core exercise; the essentials fill the 30 minutes and core returns at 45.
- **recovery Biceps session_sets.** 6 days × 60 min with bands but no anchor or bench: with no row variety left, spare time goes to curls (6 direct sets against 5). Acceptable for a pull day.

## 10. Equipment combinations

All 128 combinations (dumbbells plus any of the seven optional items), intermediate and beginner, every
day count and length. "Triggers" counts weeks (of 40) with any review trigger.

| Combination | Hard checks | Triggers | Lowest volume share |
|---|---|---|---|
| dumbbells | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands | 40/40 | 40 | Shoulders 38% |
| dumbbells, door anchor | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, door anchor | 40/40 | 34 | Shoulders 38% |
| dumbbells, bench, bands, door anchor | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, pull-up bar | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, pull-up bar | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, pull-up bar | 40/40 | 40 | Shoulders 38% |
| dumbbells, door anchor, pull-up bar | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, pull-up bar | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, door anchor, pull-up bar | 40/40 | 34 | Shoulders 38% |
| dumbbells, bench, bands, door anchor, pull-up bar | 40/40 | 31 | Core 0% |
| dumbbells, sliders | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, sliders | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, sliders | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, sliders | 40/40 | 40 | Hamstrings 43% |
| dumbbells, door anchor, sliders | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, sliders | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, door anchor, sliders | 40/40 | 34 | Calves 50% |
| dumbbells, bench, bands, door anchor, sliders | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar, sliders | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, pull-up bar, sliders | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, pull-up bar, sliders | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, pull-up bar, sliders | 40/40 | 40 | Hamstrings 43% |
| dumbbells, door anchor, pull-up bar, sliders | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, pull-up bar, sliders | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, door anchor, pull-up bar, sliders | 40/40 | 34 | Calves 50% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders | 40/40 | 31 | Core 0% |
| dumbbells, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, bands, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, door anchor, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, door anchor, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, door anchor, step | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, step | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, pull-up bar, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, pull-up bar, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, bands, pull-up bar, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, door anchor, pull-up bar, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, door anchor, pull-up bar, step | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, door anchor, pull-up bar, step | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, pull-up bar, step | 40/40 | 31 | Core 0% |
| dumbbells, sliders, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, sliders, step | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, sliders, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, sliders, step | 40/40 | 40 | Hamstrings 43% |
| dumbbells, door anchor, sliders, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, sliders, step | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, door anchor, sliders, step | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, sliders, step | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar, sliders, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, pull-up bar, sliders, step | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, pull-up bar, sliders, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, pull-up bar, sliders, step | 40/40 | 40 | Hamstrings 43% |
| dumbbells, door anchor, pull-up bar, sliders, step | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, pull-up bar, sliders, step | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, door anchor, pull-up bar, sliders, step | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders, step | 40/40 | 31 | Core 0% |
| dumbbells, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, door anchor, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, door anchor, loop band | 40/40 | 34 | Shoulders 38% |
| dumbbells, bench, bands, door anchor, loop band | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar, loop band | 40/40 | 35 | Hamstrings 43% |
| dumbbells, bench, pull-up bar, loop band | 40/40 | 35 | Shoulders 38% |
| dumbbells, bands, pull-up bar, loop band | 40/40 | 35 | Hamstrings 43% |
| dumbbells, bench, bands, pull-up bar, loop band | 40/40 | 35 | Shoulders 38% |
| dumbbells, door anchor, pull-up bar, loop band | 40/40 | 35 | Hamstrings 43% |
| dumbbells, bench, door anchor, pull-up bar, loop band | 40/40 | 35 | Shoulders 38% |
| dumbbells, bands, door anchor, pull-up bar, loop band | 40/40 | 33 | Shoulders 38% |
| dumbbells, bench, bands, door anchor, pull-up bar, loop band | 40/40 | 31 | Core 0% |
| dumbbells, sliders, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, sliders, loop band | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, sliders, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, sliders, loop band | 40/40 | 40 | Hamstrings 43% |
| dumbbells, door anchor, sliders, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, sliders, loop band | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, door anchor, sliders, loop band | 40/40 | 34 | Calves 50% |
| dumbbells, bench, bands, door anchor, sliders, loop band | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar, sliders, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, bench, pull-up bar, sliders, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, bands, pull-up bar, sliders, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, bench, bands, pull-up bar, sliders, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, door anchor, pull-up bar, sliders, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, bench, door anchor, pull-up bar, sliders, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, bands, door anchor, pull-up bar, sliders, loop band | 40/40 | 33 | Calves 50% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders, loop band | 40/40 | 31 | Core 0% |
| dumbbells, step, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, step, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, step, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, bands, step, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, door anchor, step, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, bench, door anchor, step, loop band | 40/40 | 40 | Shoulders 38% |
| dumbbells, bands, door anchor, step, loop band | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, step, loop band | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar, step, loop band | 40/40 | 37 | Shoulders 38% |
| dumbbells, bench, pull-up bar, step, loop band | 40/40 | 35 | Shoulders 38% |
| dumbbells, bands, pull-up bar, step, loop band | 40/40 | 37 | Shoulders 38% |
| dumbbells, bench, bands, pull-up bar, step, loop band | 40/40 | 35 | Shoulders 38% |
| dumbbells, door anchor, pull-up bar, step, loop band | 40/40 | 37 | Shoulders 38% |
| dumbbells, bench, door anchor, pull-up bar, step, loop band | 40/40 | 35 | Shoulders 38% |
| dumbbells, bands, door anchor, pull-up bar, step, loop band | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, pull-up bar, step, loop band | 40/40 | 31 | Core 0% |
| dumbbells, sliders, step, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, sliders, step, loop band | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, sliders, step, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, bands, sliders, step, loop band | 40/40 | 40 | Hamstrings 43% |
| dumbbells, door anchor, sliders, step, loop band | 40/40 | 40 | Hamstrings 50% |
| dumbbells, bench, door anchor, sliders, step, loop band | 40/40 | 40 | Hamstrings 43% |
| dumbbells, bands, door anchor, sliders, step, loop band | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, sliders, step, loop band | 40/40 | 31 | Core 0% |
| dumbbells, pull-up bar, sliders, step, loop band | 40/40 | 37 | Hamstrings 43% |
| dumbbells, bench, pull-up bar, sliders, step, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, bands, pull-up bar, sliders, step, loop band | 40/40 | 37 | Hamstrings 43% |
| dumbbells, bench, bands, pull-up bar, sliders, step, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, door anchor, pull-up bar, sliders, step, loop band | 40/40 | 37 | Hamstrings 43% |
| dumbbells, bench, door anchor, pull-up bar, sliders, step, loop band | 40/40 | 34 | Hamstrings 43% |
| dumbbells, bands, door anchor, pull-up bar, sliders, step, loop band | 40/40 | 34 | Core 0% |
| dumbbells, bench, bands, door anchor, pull-up bar, sliders, step, loop band | 40/40 | 31 | Core 0% |

## 11. Gym → home replacements

| Gym → home | Suitability |
|---|---|
| Barbell Back Squat → Dumbbell Squat | close (same_family_with_differences) |
| Barbell Curl → Bicep Curl | direct (same_family) |
| Barbell Row → Chest-Supported Dumbbell Row | close (same_family_with_differences) |
| Bench Press → Dumbbell Press | close (same_family_with_differences) |
| Bicep Curl → Incline Dumbbell Curl | close (same_family_with_differences) |
| Cable Crunch → Crunches | close (same_family_with_differences) |
| Cable Curl → Band Bicep Curl | close (same_family_with_differences) |
| Cable Fly → Dumbbell Fly | direct (same_family) |
| Cable Lateral Raise → Lateral Raise | close (same_family_with_differences) |
| Chest-Supported Row → Chest-Supported Dumbbell Row | direct (same_family) |
| Close-Grip Bench Press → Close-Grip Push-Up | close (same_pattern_force_region) |
| Dumbbell Row → Band Row | close (same_family_with_differences) |
| Dumbbell Shoulder Press → Arnold Press | close (same_family_with_differences) |
| Face Pull → Band Pull-Apart | related (reviewed_related) |
| Hack Squat → Goblet Squat | direct (same_family) |
| Hanging Leg Raise → Hanging Knee Raise | close (same_family_with_differences) |
| Hip Thrust → Dumbbell Hip Thrust | close (same_family_with_differences) |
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
| Rope Pushdown → Band Triceps Extension | close (same_family_with_differences) |
| Seated Cable Row → Band Row | close (same_family_with_differences) |
| Seated Cable Row → Chest-Supported Dumbbell Row | close (same_family_with_differences) |
| Seated Calf Raise → Single-Leg Dumbbell Calf Raise | related (reviewed_different_action) |
| Seated Calf Raise → Standing Dumbbell Calf Raise | related (reviewed_different_action) |
| Seated Leg Curl → Slider Leg Curl | close (same_family_with_differences) |
| Single-Arm Cable Row → Dumbbell Row | close (same_family_with_differences) |
| Standing Calf Raise → Single-Leg Dumbbell Calf Raise | close (same_family_with_differences) |
| Standing Calf Raise → Standing Dumbbell Calf Raise | direct (same_family) |
| Straight-Arm Pulldown → Dumbbell Pullover | close (reviewed_same_action) |
| Tricep Pushdown → Band Triceps Extension | close (same_family_with_differences) |

Restructures (a related substitute, listed apart): Chin-Up → Dumbbell Row, the last resort when there
is no bar, no bands and no row in the session.

## 12. Still outstanding before Phase 5

- The owner's final review of the 2- and 3-day short-week coverage and volume trade-offs,
  the phase 6 integration gate, then p5_4's separate approval with its regenerated fingerprint.
- Ability-based vertical pull for every experience level (with equipment setup, Phase 6).
- The end-to-end mobile workout and Swap test on a dedicated test account (instructions:
  `docs/test-account-mobile-e2e.md`).
- Personal-equipment filtering is required before Phase 6 exposes adaptive Programs.
