# Exercise catalog: muscle label audit

Date: 2026-12-29. Scope: all 187 catalog exercises in the offline snapshot
(`benchmarks/exercise-fixtures.js`). **Nothing here is applied.** The live catalog, Programs and swap
suggestions are unchanged. Proposals and their measured effect:
`node benchmarks/catalog-muscle-audit.js`. The judgements come from standard anatomy and from how the
catalog labels its own sibling exercises, not from a cited study.

## Result

- All 187 main muscles are usable. None is wrong enough to change on its own.
- 11 rows have a main muscle outside the twelve groups. That is right, and they stay uncounted.
- 38 rows could gain a helper muscle: 8 are clear omissions (A), 30 are wider choices (B).
- Forearms and Neck have **no direct exercise at all**. That is missing content, not a labelling mistake.

| Group | Direct | Assisting | | Group | Direct | Assisting |
|---|---|---|---|---|---|---|
| Chest | 18 | 9 | | Neck | 0 | 0 |
| Back | 32 | 15 | | Core | 17 | 7 |
| Shoulders | 18 | 4 | | Glutes | 15 | 36 |
| Biceps | 10 | 24 | | Quadriceps | 22 | 1 |
| Triceps | 13 | 21 | | Hamstrings | 15 | 8 |
| Forearms | 0 | 3 | | Calves | 9 | 0 |

Stretching and cardio rows are left out of this table, as they are in the app.

## What was asked

| Question | Finding | Recommendation |
|---|---|---|
| Forearm coverage | No forearm exercise exists. Reverse Curl and the two carries list forearms or grip as helpers. | Add real exercises (below). Do not add forearms to every pull: it would make the assisting count meaningless. |
| Neck coverage | None. The map shows 0, which is true. | Add exercises only with coaching review. Until then a custom exercise covers it. |
| Incomplete helpers | Yes, mainly hip thrusts, dips, chest presses and hinges. | Sets A1–A4 and B1–B4 below. |
| Full-body exercises | Five rows, all cardio or marching. None is a strength lift. | Leave them. They are cardio, and no single muscle fits. |
| Adductors, hip flexors | Two adductor exercises and one hip flexor stretch. Leg raises do not list hip flexors. | Keep both outside the twelve groups. Never fold adductors into quads or glutes. B4 records hip flexors honestly. |
| Unmapped history | Sets saved before exercises had an id carry only a name. The app counts them only when that name is identical, and lists the rest as "Not counted yet". | Keep that rule. Nicknames are not matched, because a wrong match is silent. The number of such rows in the live database is not known; see below. |
| Distance exercises | Farmer Carry and Suitcase Carry are saved with a number that has no unit (meters, feet or steps). | Their sets count. No volume, strength line or best set is drawn from them. Decide the unit before any distance record. |
| Ambiguous labels | See the next section. | Owner decision, no default change. |

## Ambiguous, left alone

- **Reverse Curl** has Brachialis as its main muscle, which counts as biceps. Forearms is as defensible. Changing it
  moves direct sets between groups for everyone who logged it.
- **Deadlifts** have Hamstrings as the main muscle. Glutes or back are as defensible for Conventional and Trap Bar.
- **Dips** have Triceps. Leaning forward makes them a chest exercise.
- **"Back" and "Lower Back"** are both used for hinges. Both count as Back, so only the wording differs.
- **Abs with Core as a helper** (Ab Wheel Rollout, Cable Woodchopper, side planks): one group, counted once.
- **Legs** (two walking rows) is cardio, so its vague label has no effect.

## Proposed corrections

Each only adds a helper. No direct set moves, and no swap suggestion appears or disappears; a few lists change
order. "Program effect" is the helper-weighted weekly volume in the 20 Muscle Gain gym weeks. Reviews of the
home versions compare against that number, so a change there needs its own decision.

| Set | Rows | Add | Program effect | Swap effect |
|---|---|---|---|---|
| A1 | Hip Thrust, Single-Leg Hip Thrust | Hamstrings (and Core on the single-leg one) | Hamstrings +1 to +4 in 12 weeks | None |
| A2 | Hammer Curl | Forearms | None | Order in 2 lists |
| A3 | Dips, Bench Dip, Close-Grip Bench Press | Shoulders | Shoulders +1.5 in 1 week | None |
| A4 | Romanian Deadlift, Dumbbell Romanian Deadlift | Back | Back +1 to +5.5 in 20 weeks | Order in 5 lists; Good Morning's first suggestion becomes Romanian Deadlift |
| B1 | 12 chest presses and push-ups | Shoulders | Shoulders +1.5 to +6.5 in 20 weeks | None |
| B2 | Trap Bar Deadlift | Quads | None | None |
| B3 | 13 rows | Rear Delts | Shoulders +1.5 to +9.5 in 20 weeks | None |
| B4 | Three leg raises and Sit-Up | Hip Flexors | None | Order in 4 lists |

**Recommendation:** approve A1, A2 and A3 as one small release. Decide A4, B1 and B3 together with whoever next
reviews the Programs, because they raise the volume those reviews measure. B2 and B4 can join either.

## Exercises worth adding

Candidates for a later catalog release, each needing the usual instructions, equipment and coaching review:
Wrist Curl, Reverse Wrist Curl and Dead Hang for forearms; Neck Flexion and Neck Extension for the neck, in the
picker only and never placed in a Program automatically.

## Order with other catalog work

- The pending catalog release 4 (`supabase/pending/`) checks a fingerprint of all 187 rows before it runs. **Any
  label change applied first would make it stop.** Apply corrections after it.
- Release 4 adds front-shoulder rows. Coverage and the effects above need one new run afterwards.
- PR #183 reviews coaching text and replacement pairs, and PR #215 proposes the next Program versions. This audit
  changes none of their files.

## Finding unmapped history

A read-only count for the owner to run when useful. It returns numbers and exercise names, no people:

```sql
SELECT lower(we.exercise_name) AS name, count(DISTINCT we.id) AS entries
FROM public.workout_exercises we
WHERE we.exercise_id IS NULL AND we.user_exercise_id IS NULL
GROUP BY 1 ORDER BY 2 DESC LIMIT 50;
```

## How reclassifying changes past numbers

The log is never edited. Training totals are worked out from the log and today's labels each time the page opens,
so a new label applies to the whole history at once, and undoing it restores the old numbers. A set counts at most
once per muscle group: as direct if the main muscle is in the group, otherwise as assisting. Changing a custom
exercise from one muscle to another moves its sets; it never leaves a copy behind.
