# Coach and photo evaluation

`node coach-evaluation/runner.js` runs every case offline in about a second. `coach-evaluation.test.js` runs
the same gate inside `npm test`, so CI enforces it.

**This tests our code, not a model.** Records, model replies and photos are all made up. It shows that wrong,
unsafe or missing replies are handled. It cannot show how often a real model produces them. A live evaluation
needs separate approval because it costs money.

| Metric | Question it answers |
|---|---|
| `referralRecall`, `referralTopic`, `ordinaryAnswered` | Development questions. Patterns were tuned on these, so 100% is expected |
| `freshRecall`, `freshOrdinary` | Questions written after tuning. The honest measure. Do not tune to them |
| `contextCorrect` | Are totals, trends, conflicts and gaps stated correctly? |
| `goodAnswersShown`, `badAnswersBlocked` | Do answer checks pass sound replies and stop bad ones? |
| `modelReferralsFixedText` | Does a referral always show the reviewed text? |
| `failuresGraceful` | Does every provider failure end in a safe answer? |
| `photoMeals`, `photoNoQuietError` | Right food and portion, or a visible flag? |

## Baseline rules

Same governance as `nutrition-evaluation/`. A drop, an unreviewed gain, a removed case or a different failure
fails the gate. `--write` only prints a baseline. A person reviews it and commits it with the reason. Never
change it to hide a failure. Known failures stay listed in `baseline.json`.

## History

- 2026-12-29: first baseline. The first run found missed referrals, a generic snack matched to a brand and
  whole fruit silently counted as 100 g. All three were fixed. Of 21 fresh serious questions the patterns
  caught 2, then 11 after six were widened. That gap is why the model must also classify every question.
