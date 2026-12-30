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
- `npm run verify`: 4,380 passed, 0 failed, 14 skipped.

## Order and decisions

1. Run `uncounted-sets-report.sql` once (read only). It prints exercise names, set counts and dates of one account: the owner of the built-in Routines.
   Its first line should match the screen.
2. Check every match in that list by eye and give the exact number recovered.
3. *Owner:* approve step 1 with its "Counted by name" line, then step 2.
