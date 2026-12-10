# Swap replacement pairs — trainer-level review worksheet

**2026-12-09 · Reasoned coaching review, not the owner's trainer sign-off.** Covers every replacement
Swap actually shows a member, for every exercise in the release-2 catalog. It proposes changes for the
shared QA-02/QA-10 model. It changes no code, catalog row or approved Program.

## Catalog provenance (audit step 1 — complete)

A read-only check of production MM1 `public.exercises` on 2026-12-10 03:44 UTC (owner-approved;
`REPEATABLE READ READ ONLY`, `transaction_read_only = on`, rolled back; aggregates only, no rows
exported) matched the merged private reference fixture (`c029b17`) exactly:

| Fingerprint | Production = reference |
|---|---|
| Rows | 177 |
| ID list MD5 | `5b195d9cc61eb986463bacab928227c8` |
| Full-row MD5 | `974c6fb21ff8d6ba0631aaa580d39a96` |
| JSONL MD5 | `c48ee5c184abb0ef971a6629bfb45fa4` |
| Columns / constraints / indexes MD5 | `8875a494…` / `e665cc89…` / `ea4451e9…` |
| Latest created/updated | 2026-12-05 23:13:36 UTC (release 2) |

So the reference export, and the public 177-row test catalog on `main` (`1f3e193`), describe production
as of this check. It does not guarantee future contents.

## What Swap shows today

`node benchmarks/catalog-pair-worksheet.js <main checkout>` runs the shipped `findSubstitutions` with
default limits over all 177 exercises (public catalog projection only). The full list is
`docs/catalog-replacement-pairs.tsv`.

| | Count |
|---|---|
| Exercises | 177 |
| Pairs shown | 829 (653 "Best", 176 "Other") |
| Exercises with no suggestion | 16 |
| "Best" pairs scoring below 40 | 97 |

The script's review flags (intent, position, laterality, load source, guided vs free, band, pattern,
difficulty jump) are prompts from names and metadata. Most flagged pairs are intended: Swap exists to
offer the same movement with other equipment. All 22 difficulty jumps go from harder to easier, which
is the intended direction.

## Recommendations (for owner/trainer decision)

**R** = demote from Best to Related (still listed, apart). **A** = agree. **N** = agree, with a note
in the swap explanation. Each change must land in the shared model with benchmark and golden-list
updates in the same PR, and needs independent review before Phase 6 (roadmap §10.16c).

| # | Pairs (both directions unless noted) | Today | Rec. | Coaching reason |
|---|---|---|---|---|
| 1 | Crunches, Sit-Up, Cable Crunch ↔ Lying Leg Raise, Hanging Leg/Knee Raise, Reverse Crunch | Best (22–37) | **R** | Upper-trunk spinal flexion versus hip flexion with posterior pelvic tilt. Keep Best within each group: crunch/sit-up/cable crunch; leg raise/knee raise/reverse crunch. |
| 2 | Bicycle Crunch ↔ non-rotational core; Russian Twist ↔ Cable Woodchopper | Best (16–37) | **R** | Rotation differs from flexion; seated twist and standing cable chop differ in stance, loading and intent. |
| 3 | Plank ↔ Side Plank | Best | **R** | Anti-extension versus anti-lateral-flexion. |
| 4 | Seated Calf Raise ↔ any straight-knee calf raise (standing, donkey, leg-press, single-leg) | Best | **R** | Bent knee shifts work to the soleus; straight knee trains the gastrocnemius. Keep Best within each knee position. (Ledger MODEL-2.) |
| 5 | Single-Leg Romanian Deadlift → Conventional Deadlift, Trap Bar Deadlift (one direction) | Best | **R** | Balance-limited unilateral hinge versus heavy floor pull. Romanian, Dumbbell Romanian and Stiff-Leg Deadlift stay Best. |
| 6 | Good Morning → Conventional, Sumo, Romanian Deadlift; Back Extension → Trap Bar Deadlift | Best (26–39) | **R** for the floor pulls and Trap Bar; **A** for Romanian | Light, hamstring/erector hinge versus heavy floor pulls with more knee bend. |
| 7 | Lateral Lunge ↔ Bulgarian Split Squat, Step-Up, Forward/Reverse/Walking Lunge | Best | **R** | Frontal-plane adductor-loaded lunge versus sagittal split stance. |
| 8 | Cat-Cow ↔ Supine Spinal Twist; Wall Slide ↔ Quadruped Thoracic Rotation | Best (31) | **R** | Different mobility targets (spinal flexion/extension versus rotation; scapular upward rotation versus thoracic rotation). |
| 9 | Jumping Jack, High Knees ↔ March in Place, Step Jack | Best (39) | **N** | Impact versus low-impact. Fine as regressions; say "no-jump option" / "adds impact". |
| 10 | Kettlebell Swing ↔ Cable Pull-Through | Best (27) | **N** | Same hip-extension pattern; the pull-through loses the ballistic, power intent. Fine for hypertrophy and strength slots; not as a power slot. (Ledger MODEL-1.) |
| 11 | Leg Curl, Seated/Lying Leg Curl → Hamstring Walkout | Best | **N** | Machine knee flexion versus a hip-extended bridge walkout. Acceptable home option; much lower load. Slider Leg Curl is the closer home option and should rank first. (Ledger REGRESSION-1.) |
| 12 | Leg Press → Band Squat | Best (33) | **N** | Band load is far below a leg press for most members; reasonable only when equipment limits options (the equipment filter already applies). |
| 13 | Ab Wheel Rollout → Dead Bug, Bird Dog | Best (27–33) | **A** | Same anti-extension intent; large regressions. Plank is not offered because its tracking type (time) differs, which is a correct gate. |
| 14 | Push-Up variants ↔ chest presses; Pike Push-Up ↔ shoulder presses; Pull-Up/Chin-Up ↔ pulldowns and assisted variants; Straight-Arm Pulldown ↔ Pullovers; Close-Grip Bench ↔ Close-Grip Push-Up | Best | **A** | Same movement and muscles with a different load source. |
| 15 | Flat/incline/decline press variants; seated/lying leg curls; curl variants; row variants | Best (60–80) | **A**, ordering per QA-02 | Same family; compare angle or position before equipment within the eligible class (roadmap §10.16c). |

## Exercises with no suggestion (16)

Mobility and recovery drills (90/90 Hip Rotation, Diaphragmatic Breathing, Kneeling Hip Flexor
Stretch, Pike Lean, Standing Ankle Rock, Supine Hamstring Stretch) reasonably have none.

The rest are catalog gaps, not model defects:
- **Upright Row, Front Raise:** no genuine replacement in the catalog; the reviewed empty result is
  preferred to an unsuitable one (§10.16).
- **Farmer Carry, Hip Adduction, Wall Sit, Superman, Box Jump, Mountain Climber, Treadmill Run:** each
  lacks a same-intent alternative. The most useful additions would be a suitcase carry, a band or cable
  adduction, and a no-jump step-up for box jumps.
- **Cable Kickback:** its home alternative, Band glute kickback, is already one of the seven survey
  candidates.

These feed catalog release 3 and the Gym Visual requirement list. No addition is approved here.

## Next

1. Owner/trainer decision on each R/N row above (and on any pair in the TSV).
2. Implement the approved rows once, in the shared model (variant detail such as trunk action, knee
   position, plane and intent), with benchmark and golden-list changes, then independent review.
3. Carry the gap list into release 3 and the Gym Visual requirements (milestone 5.1.6-L).
