# Program muscle coverage, and forearm and neck training

Date: 2026-12-29. A review and a proposal. **Nothing here is applied:** no Program, exercise, schedule or price changes.
Every number comes from `node benchmarks/catalog-muscle-audit.js --each`, which reads the recorded sessions of each
Program (`benchmarks/program-weeks.js`) and stops if they differ from the production exercise list of 2026-12-06.
Studies were read through search excerpts and abstracts, not in full.

## Part 1. What every Program trains

Sets a week, lowest to highest over every different week the schedule can produce. In brackets: with helper sets
counted at half. **Bold** means at least one week has no direct set.

| Program | Chest | Back | Shoulders | Biceps | Triceps | Quads | Hamstrings | Glutes | Calves | Core | Forearms | Neck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Muscle Gain | 3–20 (3–21.5) | 6–30 (6–34) | 3–24 (3–24) | **0–14** (3–27.5) | **0–15** (3–25.5) | 5–26 (5–26) | 2–15 (2–15) | **0–8** (3.5–20) | **0–13** (0–13) | 2–24 (2–24) | **0** (0–1.5) | **0** |
| Fat Loss Blueprint | 6–12 (6–12) | 6–18 (6–21) | 3–18 (3–18) | 2–9 (5–18) | **0–9** (4.5–16.5) | 6–12 (6–12) | 3–9 (3–9) | 3 (7.5–12) | **0–6** (0–6) | 6–18 (6–18) | **0** (0–1.5) | **0** |
| Glute Builder | 3–9 (3–9) | 6–15 (6–16.5) | 2–11 (2–11) | **0–6** (3–12.5) | **0–6** (2.5–12) | 6–15 (6–15) | 6–13 (6–14.5) | 13–31 (17.5–42) | **0** | 6–15 (6–15) | **0** | **0** |
| Bodyweight Foundations | 2–6 (2–6) | **0** | **0–6** (0–6) | **0** | **0** (1–6) | 5–13 (5–13) | **0** (3–5.5) | 3–6 (8.5–15) | **0** | 6–17 (7.5–21.5) | **0** | **0** |
| Home Strength | 6–9 (6–9) | 6–9 (6–9) | 2–4 (2–4) | **0–2** (3–6.5) | **0–2** (4–7.5) | 6–9 (6–9) | 3–6 (4.5–7.5) | **0–3** (6–10.5) | **0** | 4–33 (4–34.5) | **0** | **0** |
| Bodyweight Fat Loss | 6–9 (6–9) | **0** | **0** | **0** | **0** (3–4.5) | 9–23 (9–23) | **0** (4–6.5) | 6–9 (12.5–23.5) | **0** | 6–25 (7.5–28) | **0** | **0** |
| Advanced Muscle | 4–18 (4–18) | 7–21 (7–27) | 3–15 (3–15) | **0–6** (3.5–16.5) | 3–9 (5–18) | 6–20 (6–20) | 3–15 (3–15) | **0–6** (5–17) | 3–11 (3–11) | 3–9 (3–9) | **0** | **0** |
| Advanced Fat Loss | 4–15 (4–15) | 6–21 (6–22.5) | 6–18 (6–18) | **0** (3–10.5) | 2–6 (5.5–18) | 7–10 (7–10) | 6–9 (6–10.5) | **0–3** (5–11) | 3 (3) | **0–13** (0–14.5) | **0** | **0** |
| Advanced Home Strength | **0–14** (2–16) | 4–12 (4–15) | 3–23 (3–23) | 3–9 (5–15) | 3–9 (6.5–19.5) | 7–21 (7–21) | 3–11 (4–13) | 3–9 (8–25) | **0** | 3–9 (3–15) | **0** | **0** |

Short weeks explain most small gaps: with two or three days, arms and glutes are covered by presses, rows and squats.
That is normal and needs no change. These gaps are different, because they never go away:

| # | Gap | Where | Why it matters | Possible fix | Priority |
|---|---|---|---|---|---|
| G1 | No calf exercise in any week | Glute Builder, Bodyweight Foundations, Home Strength, Bodyweight Fat Loss, Advanced Home Strength | No other exercise lists calves, so the total is a true zero. The owner's [acceptance standard](fitness-programming-acceptance-standard.md) calls an avoidable recurring calf gap a deficiency. | Standing Bodyweight, Single-Leg or Standing Dumbbell Calf Raise. All are in the catalog and need nothing the Program does not already ask for. | 1 |
| G2 | No shoulder work, not even as a helper | Bodyweight Fat Loss, all weeks | Push-ups do work the front shoulder; the catalog does not say so yet. The gap is partly a label (set B1 of the audit). | Label first. Then Pike Lean (beginner) or Pike Push-Up, both without equipment. | 2 |
| G3 | No back work | Bodyweight Foundations and Bodyweight Fat Loss, all weeks | Pulling needs something to pull on. Without equipment the catalog has only Superman, which is lower back and not a row. | Say so honestly on the Program page, or add Superman. A real pull needs a band or a bar, which changes what the Program promises. | Owner's choice |
| G4 | No direct hamstring work | The same two Programs | Glute bridges help (3 to 6.5 counted sets), so it is light, not empty. | Hamstring Walkout or Bodyweight Good Morning, both without equipment. | 2 |
| G5 | No chest exercise in 2 of 13 weeks | Advanced Home Strength at 2 or 3 days | The rotation can land on Upper B alone, which has none. The next week has it. | None needed if the two-week view is accepted, or one press in Upper B. | 3 |
| G6 | No core exercise at 2 days | Advanced Fat Loss | One week in five. | One short core exercise in the first session. | 3 |
| G7 | No forearm or neck exercise | Every Program | See Part 2. | Exercise picker only. | Part 2 |

Also found:

- **Home Fat Loss has no sessions yet.** The Program exists as a planned item only, so there is nothing to review.
- **Advanced Muscle and Advanced Home Strength have day-by-day workouts stored that no schedule uses.** Only the
  upper/lower rotation runs, which is what this page measures.

**How a fix would be made.** Each is a new reviewed version of that Program, through the existing Program approval, with
its workout length checked again. It is not part of Progress 2.0. G1 is the one worth doing first: one exercise, five
Programs, no new equipment.

## Part 2. Forearms and neck

### Today

No exercise trains either one directly. Forearms get helper sets from Reverse Curl, Farmer Carry and Suitcase Carry; the neck gets none.
Progress shows that truthfully. Anyone can already log their own: a custom exercise can be set to Forearms or Neck.

### What the research says

| Question | Finding | Strength |
|---|---|---|
| Does the neck grow from normal lifting? | No. In a [12-week study](https://pubmed.ncbi.nlm.nih.gov/9189733), people who added neck extension (3 sets of 10, three times a week) grew their neck muscles by 13%. People doing the same squats, deadlifts and rows without it did not, although their thighs grew. | One small controlled study, clear result |
| How much neck work is enough? | [Once a week](https://doi.org/10.1177/036354659101900618), 8 to 12 repetitions, already raised strength. [Twice a week](https://www.sciencedirect.com/science/article/abs/pii/000399939390065I) worked better, and one set was enough at that frequency. | Two small studies |
| Is neck training safe? | [Reviews of people with neck pain](https://www.cochrane.org/CD004250/BACK_exercise-for-neck-pain) report short, mild side effects, but over half of the trials did not report on harm at all. No good evidence was found for healthy beginners at home. | Weak. Be careful |
| Does neck training prevent injury? | [Not shown.](https://pmc.ncbi.nlm.nih.gov/articles/PMC7838928/) **The app must not claim it.** | Not supported |
| Does direct wrist work add strength? | Yes. High school players who [added wrist and forearm training](https://pubmed.ncbi.nlm.nih.gov/15320673/) for 12 weeks gained more wrist and forearm strength than those who only lifted. Grip strength did not differ. | One randomized study |
| Does it make forearms bigger? | Likely, but no study was found that measured it in healthy adults. | Unknown. Do not promise size |
| Do hangs train grip? | Yes, in [trained climbers](https://pmc.ncbi.nlm.nih.gov/articles/PMC6458579/). | Not shown for beginners |

### Proposed exercises

Six, in two steps. All beginner, `isolation`, and in the **exercise picker only**.

| Step | Exercise | Needs | Counts as | Logged as | Suggested start |
|---|---|---|---|---|---|
| 1 | Dumbbell Wrist Curl | Dumbbells | Forearms | Weight and reps | 2 sets of 12 to 20 |
| 1 | Dumbbell Reverse Wrist Curl | Dumbbells | Forearms | Weight and reps | 2 sets of 12 to 20, about half the weight |
| 1 | Dead Hang | Pull-up bar | Forearms | Time | 2 sets of 10 to 30 seconds, feet able to touch down |
| 2 | Neck Hold (Hand Resistance) | Nothing | Neck | Time | 1 or 2 sets of 10 seconds in each direction, gentle push |
| 2 | Lying Neck Curl | Mat | Neck | Reps, weight optional | 1 or 2 sets of 10 to 15, no weight |
| 2 | Lying Neck Extension | Bench or bed edge | Neck | Reps, weight optional | 1 or 2 sets of 10 to 15, no weight |

The starting amounts are cautious choices, not values proven by the studies.

**Left out on purpose:** neck bridges, neck harnesses, weighted neck rotation, and anything that moves the neck fast.
Forearms are also not added as a helper to every row and deadlift: that would make the count meaningless.

### Safety text the neck exercises need

- "Move slowly. Stop if you feel pain, tingling, numbness, dizziness or a headache."
- "Ask a doctor or physical therapist first if you have had a neck injury, neck surgery, pinched nerve, or weak bones."
- "Start without weight. Never use a jerk or a partner pushing."
- Neck exercises are never suggested as a swap, never placed in a Program and never offered by Coach on their own.

A qualified trainer or physical therapist should read all three neck texts before release. This review is not that.

### What it would change

- **Progress:** the Forearms and Neck areas can fill from the catalog. Past numbers do not move.
- **Swaps and search:** tested on a copy of the catalog with Release 4 and these six rows. The catalog check passes, no existing
  exercise gets a different swap list, and every existing name still finds the same exercise. The new rows offer no
  swaps until families are added in `exercise-core.js`: the two wrist curls stay separate, because they train opposite sides.
- **Programs and adaptive plans:** none. No Program would use them.

### Order

1. Catalog Release 4, then the five helper corrections (`docs/progress-2-release-plan.md`, Track B).
2. Step 1, forearms, as its own catalog release with its own fingerprint, recovery and approval.
3. Step 2, neck, only after the professional review.

## Decisions for the owner

1. Approve a review of G1, calf raises in five Programs, as new Program versions?
2. Prepare the three forearm exercises as catalog Release 5?
3. Prepare the three neck exercises, and who reviews the safety text?
