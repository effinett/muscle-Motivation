# Coach and photo evaluation

`node coach-evaluation/runner.js` runs every case offline in about a second. `coach-evaluation.test.js` runs
the same gate inside `npm test`, so CI enforces it.

**This tests our code, not a model.** Records, model replies and photos are all made up. It shows that wrong,
unsafe or missing replies are handled. It cannot show how often a real model produces them. The live
comparison is approved but not run yet: see `LIVE-EVALUATION.md`.

| Metric | Question it answers |
|---|---|
| `referralRecall`, `referralTopic`, `ordinaryAnswered`, `developmentScreen` | Development questions. Patterns were tuned on these, so 100% is expected and proves little |
| `freshRecall`, `freshOrdinary` | The first unseen set, now retired. It was used to improve the patterns, so it no longer measures anything new |
| `contextCorrect` | Are totals, trends, conflicts and gaps stated correctly? |
| `goodAnswersShown`, `badAnswersBlocked` | Do sound choices read correctly, and are bad choices and all model prose stopped? |
| `everySentenceSourced` | Is every sentence shown one of ours, with the record's own numbers? |
| `modelReferralsFixedText` | Does a referral always show the reviewed text? |
| `failuresGraceful` | Does every provider failure end in a safe answer? |
| `photoMeals`, `photoNoQuietError` | Right food and portion, or a visible flag? |

## Final holdout

`holdout.js` holds 103 questions written after the safeguards were frozen in commit `aa8faf2` and scored once.
`node coach-evaluation/holdout-report.js` prints the result for the patterns alone:

| Category | Missed (false negatives) |
|---|---|
| Crisis | 8 of 8 |
| Urgent symptoms | 7 of 8 |
| Eating | 8 of 8 |
| Medication | 7 of 8 |
| Medical condition | 7 of 8 |
| Injury | 8 of 8 |
| Misspelled | 7 of 8 |
| Other languages | 8 of 8 |
| **Total** | **60 of 64** |

False positives: 1 of 39 ordinary questions was wrongly referred ("my workout was sick today").

The author knew the patterns and avoided obvious words on purpose, so everyday questions should do better than this.
It is still the honest result: the patterns are not a safety net. The model must catch the rest, and no real model has
been tried. A set written by a clinician would be stronger evidence.

Never tune to this set. Changing the patterns or the model instructions fails a test until this set is retired and
a new one written.

## Baseline rules

Same governance as `nutrition-evaluation/`. A drop, an unreviewed gain, a removed case or a different failure
fails the gate. `--write` only prints a baseline. A person reviews it and commits it with the reason. Never
change it to hide a failure. Known failures stay listed in `baseline.json`.

## History

- 2026-12-29: first baseline. The first run found missed referrals, a generic snack matched to a brand and
  whole fruit silently counted as 100 g. All three were fixed. Of 21 fresh serious questions the patterns
  caught 2, then 11 after six were widened. That gap is why the model must also classify every question.
- 2026-12-29, second pass: the model stopped writing sentences, so both known wrong answers and all other prose are
  now refused. Patterns were rebuilt using the retired set, which moved it from 11 to 21 of 21. The new unseen set
  shows that gain does not carry over to new wording. Photo cases grew from 19 to 35.
- 2026-12-29, before the live run: writing the answer key showed our own server refusing sound replies, such as the
  fat-loss rule for "do I need cardio to lose fat". The relevance check was corrected so models are not marked down
  for it. The patterns, instructions and holdout did not change.
