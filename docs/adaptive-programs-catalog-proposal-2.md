# Adaptive Programs — catalog proposal 2 (for owner review)

> **Status (2026-12-04): the seven recommended additions, the alias move, and Hamstring Walkout and
> Close-Grip Push-Up as equipment-free are owner-approved for preparation; Lying Dumbbell Leg Curl is
> not added.** They are prepared as a separate guarded release (`docs/adaptive-programs-catalog-release-2.md`),
> not applied. Refinements from that review are in the release: a loop band (not any band) for the
> assisted chin-up, an ability gate and safe access for negatives, a beginner regression for the
> close-grip push-up, tempo-aware durations, and chin-up selection by ability rather than a fixed
> ladder. Roadmap 4.3.9H; requested in the owner review of the Phase 4 draft (PR #165).

## 1. Summary

| # | Candidate | Already in the catalog? | Recommendation | Fixes (Phase 4 review triggers) |
|---|---|---|---|---|
| 1 | Dumbbell Bent-Over Row | No — but its alias "bent over dumbbell row" points at Dumbbell Row (one-arm) | **Add** (priority 1, owner-preferred over Renegade Row) | Back volume, dumbbells only (41% → est. 75%+); biceps-filling on pull days |
| 2 | Floor Dumbbell Pullover | Dumbbell Pullover exists (needs a flat bench) | **Add** (priority 2) | Straight-arm / pullover slot without a bench |
| 3 | Dumbbell Hip Thrust | Hip Thrust (barbell), Machine, Smith and Single-Leg (bodyweight) exist | **Add** (priority 3) | Loaded glute work with a bench; replaces the single-leg bridge workaround |
| 4 | Lying Dumbbell Leg Curl | Lying Leg Curl (machine) exists, aliases "prone leg curl", "lying hamstring curl" | **Do not add as a default** (§3.4) | — |
| 5 | Hamstring Walkout | No | **Add** (priority 1) | Hamstrings with no sliders (0% at 3 days × 30 min); isolation coverage |
| 6 | Assisted Chin-Up | Assisted Pull-Up exists, but as a **machine** | **Add a band-assisted chin-up** (priority 1) | Vertical pull for beginners with a bar |
| 7 | Negative Chin-Up | No | **Add** (priority 1) | Vertical pull progression; ability-gated (§3.7) |
| 8 | Close-Grip Push-Up | No (Diamond Push-Up is not in the catalog either) | **Add** (priority 2) | Close-Grip Bench Press home slot (currently skipped) |

Recommended batch: **7 additions** (all but #4), plus **one alias move** on an existing row (§3.1).
Every new row needs: catalog row, `REQUIREMENTS` entry, curated suitability family where its class
must be `close` or `direct` (§4), training-intent review (validation gate), and a Gym Visual video ID
(§6).

## 2. How the existing catalog was checked

Against the 170-row catalog (fixture snapshot = production after the Phase 3 release), by name and by
every alias, for: row, pullover, hip thrust, leg curl, hamstring, walkout, chin, pull-up, assisted,
negative, close-grip, diamond. Findings that change the proposal:

- **"bent over dumbbell row" is an alias of Dumbbell Row** (the one-arm row). A two-arm Dumbbell
  Bent-Over Row needs that alias moved to the new row, or the resolver would keep logging it as the
  one-arm row.
- **Assisted Pull-Up** is the machine version (aliases "machine assisted pull up", "assisted pull
  ups"). A home band-assisted chin-up must be a separate row so equipment and history stay honest.
- **Lying Leg Curl** already owns "lying hamstring curl" and "prone leg curl"; a dumbbell version would
  need distinct aliases ("dumbbell leg curl").
- **Inverted Row** exists (bodyweight) but has no home requirement: it needs a sturdy bar at hip height.
  Not proposed for home use — a table edge is not a safe anchor.

## 3. Candidates

Rep ranges and rest are chosen for progression (owner preference); "per side" = unilateral.

### 3.1 Dumbbell Bent-Over Row — add

- **Row:** Dumbbell Bent-Over Row · equipment Dumbbell · primary Back · secondary Biceps, Shoulders ·
  horizontal_pull · pull · intermediate · bilateral · weight_reps. Aliases: "bent over dumbbell row"
  (**moved from Dumbbell Row**), "two arm dumbbell row", "db bent over row".
- **Requires:** dumbbells. **Prescription:** 8–12 reps, 90 s rest. Hip hinge at about 45°, neutral
  spine, pull to the lower ribs.
- **Why:** the only meaningful second horizontal pull with dumbbells alone. Both arms at once — half
  the time of the one-arm row for the same sets — and a different stimulus (more upper-back, bilateral
  hinge hold). Renegade Row is anti-rotation core plus a row and loads poorly; not proposed.
- **Suitability (current rules):** close to Barbell Row, Seated Cable Row, Chest-Supported (Dumbbell)
  Row and Dumbbell Row (`same_pattern_force_region`). Should join the Barbell Row family (curated) so
  Barbell Row → Dumbbell Bent-Over Row is *direct*.
- **Safety:** lower-back fatigue in long sessions; cue "chest-supported row if your lower back tires".
- **Alias move:** changes an existing row (needs approval). Logged history is keyed by exercise id, so
  past logs stay with Dumbbell Row.

### 3.2 Floor Dumbbell Pullover — add

- **Row:** Floor Dumbbell Pullover · Dumbbell · primary Back (lats) · secondary Chest, Triceps ·
  pattern as Dumbbell Pullover · beginner · bilateral. Aliases "floor pullover", "db floor pullover".
- **Requires:** dumbbells. **Prescription:** 12–15 reps, 60 s, one dumbbell held in both hands.
- **Why:** the Straight-Arm Pulldown slot has no home exercise without a bench, so its sets currently
  pile onto rows (now capped at 5). Lying on the floor the arms stop at the floor — reduced range, like
  the floor press (`REDUCED_RANGE_BY_NAME` entry).
- **Suitability:** isolation, so it must join the curated pullover family (`CLOSE_GROUPS` already pairs
  straight-arm pulldown and pullover) to be *close* to Straight-Arm Pulldown and Dumbbell Pullover.

### 3.3 Dumbbell Hip Thrust — add

- **Row:** Dumbbell Hip Thrust · Dumbbell · primary Glutes · secondary Hamstrings · hinge · push ·
  beginner · bilateral. Aliases "db hip thrust", "dumbbell glute thrust".
- **Requires:** dumbbells + flat bench (upper back on the bench). Without a bench it is a glute bridge,
  which already exists. **Prescription:** 10–15 reps, 90 s; dumbbell across the hips on a folded towel.
- **Why:** the gym Hip Thrust currently becomes a Single-Leg Glute Bridge (dumbbell on the hip once 15
  is easy) — unilateral, so twice as long, and awkward to load. The bilateral thrust is faster and
  loads better; the single-leg bridge stays as the no-bench option.
- **Suitability:** close to Hip Thrust and to Single-Leg Glute Bridge. Should join the hip-thrust family.
- **Load note:** one dumbbell limits load; past ~20 reps the single-leg version or a pause at the top is
  the progression (§5).

### 3.4 Lying Dumbbell Leg Curl — do not add as a default

**Holding a dumbbell between the feet, face down, was evaluated and is not recommended as a programmed
default:**

- **Dropping risk.** The dumbbell is held by squeezing the feet; when the hamstrings fatigue near the
  last reps the grip fails at the top of the curl, where the weight is over the back of the knees,
  calves or glutes. Risk rises exactly when the set is hardest.
- **Setup and exit.** Getting a dumbbell between the feet while lying face down needs a partner or an
  awkward self-placement; getting out of the position with the weight is just as awkward.
- **Load is low and fixed.** Only a light dumbbell is practical, so the exercise reaches failure by
  grip, not by hamstring effort — a poor stimulus.
- **Bench version** (lying on a bench, knees off the end) is safer than the floor, but still has the
  grip problem.

Hamstring Walkout (§3.5) and the existing Slider Leg Curl cover the slot more safely. If ever added, it
should be an option only for kits with a bench, light dumbbells, and a cue to stop before grip fails.

### 3.5 Hamstring Walkout — add

- **Row:** Hamstring Walkout · Bodyweight · primary Hamstrings · secondary Glutes · isolation ·
  pull · beginner · bilateral · reps. Aliases "glute bridge walkout", "bridge walkout".
- **Requires:** nothing (**equipment-free**: joining the equipment-free allowlist is a separate
  approval). **Prescription:** 6–10 reps (one walk out and back = 1 rep), 60 s.
- **Technique:** glute-bridge position, small heel steps out until the knees are nearly straight, then
  back, hips up throughout. Stop if the hamstrings cramp — common the first sessions.
- **Why:** a hamstring exercise with no equipment and no grip, for the leg curl slot when there are
  no sliders. Progression: more reps → slower steps → single-leg walkout (not proposed yet).
- **Suitability:** isolation; must join the curated leg-curl family (with Slider Leg Curl and the
  machine curls) to be *close* to Leg Curl.

### 3.6 Band-Assisted Chin-Up — add (the "Assisted Chin-Up")

- **Row:** Band-Assisted Chin-Up · Band · primary Back · secondary Biceps · vertical_pull · pull ·
  beginner · bilateral · reps. Aliases "band assisted chin up", "assisted chin-up", "band chin-up".
- **Requires:** pull_up_bar + resistance_bands (a **loop** band over the bar; under one foot or knee).
  Not a chair or a partner holding the feet: a chair can slide, and partner assistance can't be
  prescribed or progressed.
- **Prescription:** 5–10 reps, 90 s rest. Progression: when 10 is easy for all sets, a lighter band;
  when the lightest band allows 8, switch to full Chin-Ups.
- **Safety:** step out of the band carefully at the bottom — a band slipping off the foot can snap
  back. Check the band for nicks before each session.

### 3.7 Negative Chin-Up — add (ability-gated)

- **Row:** Negative Chin-Up · Bodyweight · primary Back · secondary Biceps · vertical_pull · pull ·
  beginner · bilateral · reps. Aliases "eccentric chin-up", "chin-up negative".
- **Requires:** pull_up_bar + a **safe way to reach the top**: a sturdy box or bottom stair tall
  enough to put the chin over the bar (the `step` item is too low). The household alternative list
  must say so, and the app must ask before prescribing it.
- **Ability gate:** only for someone who can hold the top position (chin over the bar, elbows bent)
  for **about 5 seconds** with control. Otherwise Band-Assisted Chin-Up or Band Lat Pulldown.
- **Prescription:** 3–6 reps, lower over **3–5 seconds**, 90–120 s rest. Step up between reps; never
  jump to the top.
- **Progression:** longer lowering (3 → 5 s), then more reps (3 → 6), then attempt full chin-ups.
- **Safety:** stop the set when a lowering gets shorter than 2 s (control lost); drop with bent knees.

**Vertical-pull ladder (all levels):** Band Lat Pulldown (bands + anchor) → Band-Assisted Chin-Up →
Negative Chin-Up → Chin-Up. For someone who can do none of these yet and has no bands: the
approved last-resort restructure (Dumbbell Row / Dumbbell Bent-Over Row) keeps back work.

### 3.8 Close-Grip Push-Up — add

- **Row:** Close-Grip Push-Up · Bodyweight · primary Triceps · secondary Chest, Shoulders ·
  horizontal_push · push · intermediate · bilateral · reps. Aliases "narrow push-up", "triceps
  push-up". (Not "diamond push-up": hands touching under the chest is a different, more wrist- and
  elbow-stressful position.)
- **Requires:** nothing (equipment-free allowlist is a separate approval). **Prescription:** 8–15
  reps, 90 s; hands just inside shoulder width, elbows close to the body.
- **Why:** close to Close-Grip Bench Press under the current rules (`same_pattern_force_region`), so it
  can be the written home exercise for that slot. Bench Dip stays out as the automatic choice
  (shoulder comfort: deep shoulder extension under load).
- **Beginner option:** Incline Push-Up with the same narrow hands (or the plain Incline Push-Up).

## 4. What each addition needs in code (once approved)

- Catalog row + migration (same release package as Phase 3).
- `REQUIREMENTS` entry in `program-variants.js` (and the equipment-free allowlist for #5 and #8 if approved).
- Curated suitability: families in `exercise-core.js` for #1, #2, #3, #5 (isolation and same-family
  cases are not reached by the pattern rule), training intent reviewed (all are `strength`).
- Home slots in `benchmarks/muscle-gain-home.js`, the matrix rerun, and the review package regenerated.
- A Gym Visual video ID (§6).

## 5. Limited resistance and ability — future personalization requirements

Recorded for the roadmap (4.3.9H, with §10.16b prescription intelligence). **Not built.**

1. **Maximum available dumbbell weight.** Profile equipment should record the heaviest dumbbell (or
   adjustable range) the person owns. Today nothing assumes a weight per person, but rep ranges were
   chosen for moderate dumbbells.
2. **Progression when the weight runs out.** `progression.js` asks for more weight when the top of
   the range is reached. When the person is already at their heaviest dumbbell the method is **chosen
   for the exercise, the available resistance, effort, recovery and goal** — not a fixed order (owner,
   2026-12-04). The candidates: reps above the range (to a cap), slower lowering, a pause at the hardest
   point, a unilateral variation, or a harder exercise in the same family. **Shorter rest is never an
   automatic hypertrophy progression step.** Never "add weight" that doesn't exist.
3. **Ability-based selection.** Exercises like chin-ups, negatives and pistol squats need a
   demonstrated ability, not just equipment: ask once (e.g. "Can you do one chin-up?" "Can you hold
   the top for 5 seconds?"), then choose assisted, eccentric or unassisted work from what the person
   can do — not a rigid ladder (§3.7). The engine already has the hook (`ABILITY_REQUIREMENTS`,
   `ctx.abilities`); nothing records abilities yet.
4. **Stimulus vs. counted sets.** With light weights a set counted as "hard" may not be; the review
   package now says set counts are estimated volume, not stimulus. Effort (reps in reserve) logging
   would close the gap later.

## 6. Gym Visual procurement list (5.1.6-L)

Every approved addition joins the one consolidated catalog-to-video-ID list for the single bulk order.
Pending approval, these need a Gym Visual match:

| Exercise | Likely Gym Visual match | Note |
|---|---|---|
| Dumbbell Bent-Over Row | standard | common |
| Floor Dumbbell Pullover | maybe | may only have the bench pullover; flag if no match |
| Dumbbell Hip Thrust | standard | common |
| Hamstring Walkout | maybe | flag if no match |
| Band-Assisted Chin-Up | maybe | flag if no match |
| Negative Chin-Up | maybe | could reuse the chin-up demo with a slow-lowering note |
| Close-Grip Push-Up | standard | common |

No order is placed and no money is spent without the owner's approval.
