# Uncounted sets: proposal

Date: 2026-12-30. **Not in use.** The code and tests are here, no page calls them, and no stored data changes.

## The question

The Training screen lists 406 of the owner's sets as "Not counted yet". Can they get a muscle without classifying them by hand?

**Partly, by rule. The exact share is not known yet.** It depends on the exercise names, which only a read of the production
log can show. `uncounted-sets-report.sql` does that. Whatever the rule cannot prove stays on the list.

## Why sets are not counted

| Cause | Today | Can a rule settle it? |
|---|---|---|
| A custom exercise nobody has classified. Custom exercises never had muscles before 2026-12-29 | Its name is never looked at, even if it is exactly a catalog name | Yes, if the name is a catalog name or alias |
| An old row that holds only a name, from before exercises had ids | Counts only for an identical catalog name. "DB Bench Press" does not count | Yes, for aliases, plurals and short forms |
| An old row whose name nothing knows | Shown as "Name only", and the person has **no way** to choose a muscle | No. Needs the review below |

Background, all accounts together, from the August audit in `ROADMAP-HISTORY.md`: 36% of logged exercises were name-only and 11% custom.
The catalog has grown from 57 exercises to 187 since, so a name that had to be custom then may be a catalog name now.

## Step 1: count what the name proves (built, switched off)

In this order. The first that answers decides:

1. The exercise's own id, as today.
2. **What the person chose always wins**, "None of these" included. Their choice also answers for another exercise of theirs with the identical name.
   Two different choices answer nothing.
3. The name is a catalog name, or one of the aliases the catalog records, apart from case, punctuation, plural and the short forms the
   exercise search already uses. Exactly one exercise may answer.
4. Anything else stays uncounted: near matches, several candidates, or a name that says another muscle than the match.

| Logged name | Result |
|---|---|
| Barbell Bench Press, DB Bench Press | Chest |
| Pull ups, Cable Curls, T Bar Rows, RDL | Counted for their catalog exercise |
| Chest Dips | Asks: the catalog's Dips are a triceps exercise |
| Smith Machine Incline Press | Asks: chest or shoulders |
| Bench, Curl, Rows | Asks: several exercises |
| Landmine Press, Wrist Curl | Asks: not in the catalog |

**What it does not do**

- It writes nothing. The muscle is worked out when the page opens, like every other number there. Switching it off restores today's screen.
- It joins no histories. Records, last weights and progression keep the custom and the catalog exercise apart, as `exercise-log.js` decides.
- It claims no volume or strength trend where the name cannot prove what the numbers mean: holds, assisted and bodyweight exercises give sets only.

**Before it goes live** the screen needs a line such as "Counted by name (12 exercises)" with the list and a way to correct each one.
`TrainingStats.matched` already returns that list.

## Step 2: one review for the rest (not built)

One sheet with the remaining **exercises**, not sets, each with the likely muscle filled in where there is one. The person checks and confirms them together.
One answer covers every set ever logged with that exercise. It saves the choice on their own exercise, as "Choose" does today. A "name only"
row has no exercise to save it on, so confirming would add one with that exact name to their list, archived. The logged rows stay untouched.

## Not proposed: writing ids into old rows

It would change history for good, join records and last weights of exercises that only share a name, and could not be told apart from what
was really logged. The roadmap (§10.1) already decided against it. Step 1 gives the same muscle totals without it.

## Evidence

- `exercise-muscle-match.test.js`, 13 tests. All 187 catalog names and every alias find their own exercise or ask. None finds another.
- 400 invented logs with every input locked against writing: sets uncounted before = sets found + sets still uncounted, no set is direct for two muscles
  or both direct and assisting for one, and no exercise that counted before changes.
- Switched off, the results are today's. A test fails if a page starts using it unnoticed.
- `uncounted-sets-report.sql` ran in a read-only transaction on a disposable PostgreSQL 17 with two invented accounts. It gave the same sets per
  exercise as the app (261 of 261) and nothing from the other account.
- Three faults planted on purpose (near matches counted as sure, the person's choice ignored, the muscle-word rule off) each make tests fail.
- `npm run verify`: 4,380 passed, 0 failed, 14 skipped.

## How it is built

```
exercise-core.js  resolve(name)          the shared exercise search. Unchanged
      |
exercise-muscle-match.js                 sure / ask / none for one name. Pure, no page, no database
      |  passed in as `match`
training-stats.js  prepare({ ..., match })   without `match`: exactly today's result
      |
matched()  unmapped()                    counted by name  /  still uncounted
```

| Call | Gives |
|---|---|
| `ExerciseMuscleMatch.create(catalog)` | `match(name)` |
| `match(name)` | `{ status, via, row, options }`. `row` only when sure, `options` are the exercises to suggest |
| `match.meta(name, row)` | The facts `training-stats.js` counts with |
| `TrainingStats.matched(history, days, today)` | Exercises counted by name: `{ name, customId, sets, last, matched: { via, like } }` |

`via` is `name`, `alias`, or `own` for the person's own choice on an identical name.

### Confidence rules

| `exercise-core.js` says | Status |
|---|---|
| `exact_canonical` | sure |
| `normalized`, `exact_alias`, `normalized_alias`, with confidence `high` | sure, unless the name says another muscle |
| `variant`, `prefix` | ask |
| `family`, `ambiguous`, or a variant the catalog lacks | ask, with the candidates |
| No candidate | none |

- **"Says another muscle":** a muscle word in the name (chest, bicep, calf and so on) that is not the match's main muscle. "Back" and "lat" are not read
  as muscles, because of back squat and lat raise.
- **One spelling rule of its own:** "ups" is read as "up". The shared plural rule leaves three-letter words alone.
- **No typo tolerance.** A corrected spelling is a guess, so here it may only ever be a suggestion.

### Integration points, none connected

1. `body-store.js`, `loadTraining`: also read `aliases` from the catalog.
2. `weight-history.html`: load `exercise-core.js` before `exercise-log.js`, and `exercise-muscle-match.js` before `training-stats.js`.
3. `body-progress.js`: pass `match` to `TrainingStats.prepare`, and show the "Counted by name" list from `matched()`.
4. The review of step 2 would start from `unmapped()` and `match(name).options`.

### Overlap with Exercise Search 2.0

A separate effort, not in this repository yet, covers typo tolerance, aliases, ranking, muscle suggestions for old exercises and a bulk review.
Nothing here is extended until the two have been compared. What to settle then:

| Question | Why it matters |
|---|---|
| Does it change `exercise-core.js` match types or confidence? | The table above depends on them. The alias tests here fail if an answer becomes wrong |
| Which results may count without asking? | Ranked and typo-corrected results must stay suggestions |
| One resolver for both | If its resolver replaces this file, `training-stats.js` needs only the `match` shape above |
| One review screen | Step 2 here is not built, so its bulk review can take that place |

These parts do not depend on which matcher wins: the counting rules in `training-stats.js`, the 400-log check, and the report.

## Order and decisions

1. Run `uncounted-sets-report.sql` once (read only). It prints exercise names, set counts and dates of one account: the owner of the built-in Routines.
   Its first line should match the screen.
2. Check every match in that list by eye and give the exact number recovered.
3. Compare with Exercise Search 2.0 and keep one matcher.
4. *Owner:* approve step 1 with its "Counted by name" line, then step 2.
