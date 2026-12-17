# Adaptive Programs — catalog proposal 4: Front Raise and Upright Row families

> **Status: PROPOSAL FOR FITNESS REVIEW ONLY (owner-authorized 2026-12-17).** Nothing here is in the
> live catalog, the fixtures or any migration, and no SQL has been generated. Inserting any row needs
> a separate approval of the exact rows, the generated SQL and its recovery, and the code entries in
> section 5. Rows: `benchmarks/catalog-proposal-4.js`. Synthetic validation: `catalog-proposal-4.test.js`.

> **Amended 2026-12-17 (owner decisions on #214/#215), and superseded for implementation by #216.**
> - Dumbbell Upright Row is **close**: its grip detail is `independent`, meaning independent hand paths.
>   Treat it as direct only if equivalence is shown and reviewed.
> - Plate Front Raise uses the equipment tag `Plate`.
> - The Upright Row text asks for controlled execution and a comfortable range. It never asks anyone to
>   go higher.
>
> `benchmarks/catalog-proposal-4.js` holds the same rows and text as #216's
> `benchmarks/home-catalog-additions-4.js`. The test `catalog-proposal-4.test.js` checks that they
> agree whenever release 4 is present. Where the text below says otherwise, the amendment wins. Release 4
> still needs its own SQL approval.

## 1. The gap

Front Raise (Dumbbell, Front Delts, isolation) and Upright Row (Barbell, Shoulders + Traps,
`vertical_pull`, intermediate) are each the **only member of their family**. Swap therefore offers
nothing direct or close for either, and a person with only bands at home has no version of them.
Lateral raises (a different joint action: abduction, not flexion), presses (compound vs isolation),
shrugs and face pulls (different muscles) are **not** replacements. The engine already says so, and
this proposal keeps it that way.

## 2. Summary

| # | Exercise | Equipment tag | Needs (home kit) | Proposed vs family member | Home |
|---|---|---|---|---|---|
| 1 | Cable Front Raise | Cable | — (gym only) | **direct** to Front Raise | no |
| 2 | Band Front Raise | Band | resistance bands | **close** (resistance: elastic) | yes |
| 3 | Plate Front Raise | Plate | — (gym only) | **close** (grip: two hands on one plate) | no |
| 4 | Cable Upright Row | Cable | — (gym only) | **direct** to Upright Row | no |
| 5 | Dumbbell Upright Row | Dumbbell | dumbbells | **close** (grip: independent hand paths; amended 2026-12-17) | yes |
| 6 | Band Upright Row | Band | resistance bands | **close** (resistance: elastic) | yes |

None is equipment-free, and none is classified Bodyweight. Catalog 187 → 193 if all six are approved.

## 3. Per-exercise review

Every row copies its family member's `category`, `primary_muscle`, `secondary_muscles`,
`movement_pattern`, `force_type`, `tracking_type` and `default_unit`, so the classification is
the same movement with a different load source. Instructions and tips (the catalog's safety field)
are in the rows file.

### 3.1 Cable Front Raise
- **Aliases:** `cable front raises`, `low cable front raise`.
- **Equipment:** a cable station, low pulley, with a straight bar or rope.
- **Muscles:** Front Delts (primary); no secondary, as for Front Raise.
- **Biomechanics:** shoulder flexion, isolation, push, bilateral.
- **Resistance:** a cable. Tension is more even through the range than a dumbbell, which is
  hardest at shoulder height.
- **Ability:** beginner.
- **Range of motion:** from the thighs to shoulder height. Going higher shifts work to the upper
  traps and can pinch the shoulder.
- **Shoulder comfort:** a neutral (thumbs-up) rope grip is often more comfortable than an overhand bar.
- **Common mistakes:** leaning back, swinging, raising above shoulder height, shrugging.
- **Relationships:** **direct** to Front Raise. Same movement, loading direction, range and
  laterality; the engine records no difference.

### 3.2 Band Front Raise
- **Aliases:** `resistance band front raise`, `band front raises`.
- **Equipment:** a resistance band, stood on.
- **Muscles:** Front Delts.
- **Biomechanics:** shoulder flexion, isolation.
- **Resistance:** elastic. Tension rises toward the top.
- **Ability:** beginner.
- **Range of motion:** to shoulder height.
- **Shoulder comfort:** lower the band slowly instead of letting it snap back, and check it for
  nicks before every set.
- **Common mistakes:** letting the band yank the arms down, leaning back, raising too high.
- **Relationships:** **close** to Front Raise, Cable Front Raise and Plate Front Raise. Resistance
  type is the meaningful difference, the same rule that makes Band Lateral Raise close to
  Lateral Raise (§10.16, #212).

### 3.3 Plate Front Raise
- **Aliases:** `plate raise`, `weight plate front raise`, `plate front raises`.
- **Equipment:** one weight plate held by its edges; gym only. Its equipment tag is `Other`, so a
  "dumbbell" or "barbell" filter never shows it.
- **Muscles:** Front Delts.
- **Biomechanics:** shoulder flexion with both hands on one implement, a neutral grip.
- **Resistance:** a constant load.
- **Ability:** beginner.
- **Range of motion:** to shoulder height.
- **Shoulder comfort:** the neutral grip suits many shoulders. Plate jumps are large, so progress
  reps first.
- **Common mistakes:** gripping only the face of the plate (it can slip), swinging, leaning back.
- **Relationships:** **close** to the other front raises. The grip (two hands on one plate) is the
  one meaningful difference, recorded as a variant detail (section 5).

### 3.4 Cable Upright Row
- **Aliases:** `cable upright rows`, `low cable upright row`.
- **Equipment:** a low pulley with a straight bar or rope; gym only.
- **Muscles:** Shoulders (primary), Traps (secondary), as for Upright Row.
- **Biomechanics:** vertical pull led by the elbows, compound, intermediate.
- **Resistance:** a cable.
- **Range of motion:** elbows to about shoulder height, or lower.
- **Shoulder comfort:** use a shoulder-width or wider grip, because a narrow grip pinches. A rope
  lets the hands separate at the top.
- **Common mistakes:** narrow grip, pulling the elbows above the shoulders, leaning back, leading
  with the hands.
- **Relationships:** **direct** to Upright Row: the same movement with a different fixed load source.

### 3.5 Dumbbell Upright Row
- **Aliases:** `db upright row`, `dumbbell upright rows`.
- **Equipment:** dumbbells. Home: yes (the reference kit).
- **Muscles:** Shoulders and Traps.
- **Biomechanics:** vertical pull, compound, intermediate.
- **Resistance:** constant load; the two arms move independently.
- **Range of motion:** elbows to shoulder height or lower.
- **Shoulder comfort:** the free hand path is usually kinder than a fixed bar.
- **Common mistakes:** the dumbbells drifting away from the body, shrugging, going too high.
- **Relationships:** **direct** to Upright Row, by the same reasoning that made Dumbbell
  Bent-Over Row direct to Barbell Row (release-2 proposal §3.1).
- **Decision for the trainer:** should the freer hand path count as a meaningful difference
  (*close*)? The engine records none today. Section 6 has the question.

### 3.6 Band Upright Row
- **Aliases:** `resistance band upright row`, `band upright rows`.
- **Equipment:** a resistance band, stood on. Home: yes.
- **Muscles:** Shoulders and Traps.
- **Biomechanics:** vertical pull, compound, intermediate.
- **Resistance:** elastic, hardest at the top. The top is where shoulders are most likely to pinch.
- **Range of motion:** elbows at or below shoulder height. Choose a lighter band before shortening
  the range.
- **Shoulder comfort:** the tips say so explicitly.
- **Common mistakes:** fighting the band at the top, narrow grip, snapping back.
- **Relationships:** **close** to the other upright rows (resistance type).

## 4. Synthetic validation (`catalog-proposal-4.test.js`)

These checks run on a sandboxed copy of the real engine with the section 5 entries applied:

- **Proposal only:** no id is in the 187-row fixture, any `supabase/**/*.sql`, the equipment-free
  pool or `REQUIREMENTS`.
- **Duplicates:** no name or alias collides with any existing name or alias, and the catalog
  validator reports no errors.
- **Engine dependency:** without the exercise-core entries the front raises join no family
  (`not_replacement`), so the release must ship them.
- **Proposed classes:** each relationship in section 2 is produced in both directions. Outside the
  family, each new row is classified exactly as its live family member is against Face Pull, Lateral
  Raise, Dumbbell Shrug, Rear Delt Fly and Dumbbell Shoulder Press. Nothing new is forced across
  movements.
- **Swap order:**
  - Front Raise: Cable, Band, Plate.
  - Upright Row: Dumbbell, Cable, Band.
- **Containment:** for all 187 existing exercises, every existing candidate keeps its tier, class
  and order. Only the Front Raise and Upright Row lists gain members.
- **Resolver:** every new name and alias resolves to its row with high confidence. `front raise`,
  `dumbbell front raise`, `db front raise`, `upright row`, `barbell upright row` and
  `lateral raise` keep their existing exercise.

## 5. Code the release would need (not made)

- **`exercise-core.js` `FAMILY_BY_NAME`:**
  - `cable front raise`, `band front raise` and `plate front raise` → `front-raise`
  - `cable upright row`, `dumbbell upright row` and `band upright row` → `upright-row`
- **`exercise-core.js` `VARIANT_DETAIL_BY_NAME`:** `plate front raise` → `{ grip: 'plate' }`; `dumbbell upright row` → `{ grip: 'independent' }` (amended).
- **`exercise-requirements.js` `REQUIREMENTS`** (#214):
  - Band Front Raise and Band Upright Row: `[['resistance_bands']]`
  - Dumbbell Upright Row: `[['dumbbells']]`
  - Cable and plate versions get no entry, so they are gym only (fail closed).
- **Pins to update with reasons:**
  - the release-containment counts
  - the membership fingerprint in `exercise-suitability.test.js`
  - `exercise-cases.jsonl`: add resolver cases for the six names

## 6. Needs a trainer decision

1. Approve or reject each of the six rows, its text, and its class (section 2).
2. Dumbbell Upright Row: **decided 2026-12-17: close** unless direct equivalence is demonstrated and reviewed.
3. Is Plate Front Raise worth adding at all? It is gym-only, and Cable Front Raise already covers
   the gym.
4. Programming need. In the production Routine snapshot (`benchmarks/program-exercises-2026-12-06.json`)
   only Advanced Home Strength (a hidden draft, dumbbells + bands) prescribes Front Raise. No Routine
   prescribes Upright Row, and the approved Muscle Gain home programming uses neither. The three home
   versions would mainly serve Swap, plus a band-only Swap for that draft's Front Raise. Confirm that is
   enough reason, or defer them until a programming need exists (release 3 deferred them for that reason).
