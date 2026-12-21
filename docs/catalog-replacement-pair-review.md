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

## Decided (owner, 2026-12-09) — implemented in PR #194

1. Crunches and leg raises are not Best substitutes for one another.
2. Seated and standing calf raises stay distinct (listed as Related).
3. Heavy floor deadlifts are not Best substitutes for single-leg Romanian deadlifts.
4. Slider Leg Curl ranks above Hamstring Walkout for leg curls.

These do not approve the other pairs. Everything not listed below stays as Swap shows it today.

## Remaining decisions — one package (approve, change or reject each group)

| Group | Proposal | Pairs affected |
|---|---|---|
| A. Rotation core | Rotation (Bicycle Crunch, Russian Twist, Cable Woodchopper) is Related, not Best, to non-rotational core; Russian Twist ↔ Woodchopper Related | ~14 |
| B. Plank family | Plank ↔ Side Plank Related (anti-extension vs anti-lateral flexion) | 2 |
| C. Light hinges → floor pulls | Good Morning and Back Extension → Conventional, Sumo, Trap Bar Deadlift Related (Romanian deadlifts stay Best) | ~8 |
| D. Lunge planes | Lateral Lunge ↔ sagittal lunges, split squats and step-ups Related (PR #194 already ranks it last) | ~12 |
| E. Mobility drills | Cat-Cow ↔ Supine Spinal Twist; Wall Slide ↔ Quadruped Thoracic Rotation Related | 4 |
| F. Explanation notes, no class change | Impact (jumping jack ↔ march/step jack); swing ↔ pull-through loses power intent; band squat ≪ leg press load | ~10 |
| G. Catalog release 3 gaps | Suitcase carry; band/cable hip adduction; no-jump step-up for box jump; bent-knee home calf raise (new: Seated Calf Raise now has no Best at home); plus the seven survey candidates | additions |

Recommendation: approve A–F as proposed; G feeds release 3 and the Gym Visual list.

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
