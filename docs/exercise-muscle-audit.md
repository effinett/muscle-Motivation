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

Each only adds a helper, so no direct set moves. "Program effect" is the helper-weighted weekly volume (a helper set
counts half) in the 20 Muscle Gain gym weeks. Program reviews compare against that number, so a change there needs its own
decision. **No Program's exercises, sets or reps change in any case.** Released as whole sets, no swap suggestion appears or
disappears and a few lists change order. Released in part, some do: see the 32 below.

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

## The six recommended corrections

A1, A2 and A3 are ready as one isolated, unapplied change: `supabase/pending/catalog_secondary_muscles.sql` with its
recovery, proven by `benchmarks/test-catalog-secondary-muscles.sh`. **It needs catalog Release 4 first** and refuses to
run without it. After it runs, Release 4's own recovery refuses, so Release 4 is then only corrected forward.

What people would see: the six exercise pages list the helper under "Also works", and past and future sets of those
exercises count as assisting sets for it. What reviewers would see: more hamstring volume, most of all in Glute Builder.

The numbers below use the catalog as Release 4 leaves it, and add the Fat Loss Blueprint and Glute Builder at 2 to 6
days a week. The other six Programs have no weekly sets in this repository, so only their use of an exercise is counted.
The rule is the same everywhere: one set adds one assisting set, or half a set of review volume.

| Release | Rows | Review volume a week | Swap suggestions |
|---|---|---|---|
| The six (pending SQL) | 6 | Shoulders: Muscle Gain +1.5 (1 of 20 weeks); Hamstrings: Muscle Gain +1 to +4 (12 of 20 weeks), Fat Loss +1.5 (5 of 5 weeks), Glute Builder +3.5 to +6.5 (5 of 5 weeks); Core: Glute Builder +1.5 (3 of 5 weeks) | New order for Hammer Curl, Reverse Curl |
| The six and every “Add” | 11 | Shoulders: Muscle Gain +1.5 (1 of 20 weeks); Hamstrings: Muscle Gain +1 to +4 (12 of 20 weeks), Fat Loss +1.5 (5 of 5 weeks), Glute Builder +3.5 to +6.5 (5 of 5 weeks); Core: Glute Builder +1.5 (3 of 5 weeks) | New order for Hammer Curl, Hanging Knee Raise, Lying Leg Raise, Reverse Curl, Sit-Up, Hanging Leg Raise |
| Those and every “with the Program review” | 33 | Back: Muscle Gain +1 to +5.5 (20 of 20 weeks), Fat Loss +1.5 to +3 (5 of 5 weeks), Glute Builder +1.5 to +3.5 (5 of 5 weeks); Shoulders: Muscle Gain +3 to +13 (20 of 20 weeks), Fat Loss +3 to +6 (5 of 5 weeks), Glute Builder +1.5 to +4.5 (5 of 5 weeks); Hamstrings: Muscle Gain +1 to +4 (12 of 20 weeks), Fat Loss +1.5 (5 of 5 weeks), Glute Builder +3.5 to +6.5 (5 of 5 weeks); Core: Glute Builder +1.5 (3 of 5 weeks) | New order for Hammer Curl, Hanging Knee Raise, Lying Leg Raise, Conventional Deadlift, Trap Bar Deadlift, Bench Press, Sumo Deadlift, Good Morning, Back Extension, Chest-Supported Row, Chest-Supported Dumbbell Row, Inverted Row, Reverse Curl, Sit-Up, Hanging Leg Raise. New first suggestion, Good Morning: Stiff-Leg Deadlift → Romanian Deadlift. Different exercise offered, Bench Press: Decline Bench Press → Incline Bench Press; Inverted Row: Seated Cable Row → Smith Machine Row |
| All 38 | 38 | Back: Muscle Gain +1 to +5.5 (20 of 20 weeks), Fat Loss +1.5 to +3 (5 of 5 weeks), Glute Builder +1.5 to +3.5 (5 of 5 weeks); Shoulders: Muscle Gain +3 to +17.5 (20 of 20 weeks), Fat Loss +4.5 to +10.5 (5 of 5 weeks), Glute Builder +3 to +9 (5 of 5 weeks); Hamstrings: Muscle Gain +1 to +4 (12 of 20 weeks), Fat Loss +1.5 (5 of 5 weeks), Glute Builder +3.5 to +6.5 (5 of 5 weeks); Core: Glute Builder +1.5 (3 of 5 weeks) | New order for Hammer Curl, Hanging Knee Raise, Lying Leg Raise, Conventional Deadlift, Trap Bar Deadlift, Sumo Deadlift, Good Morning, Back Extension, Reverse Curl, Sit-Up, Hanging Leg Raise. New first suggestion, Good Morning: Stiff-Leg Deadlift → Romanian Deadlift |

## The remaining 32, one by one

Each row alone, everything else unchanged. **Add** is safe with the next label release. **Add, with the Program
review** is sound anatomy that raises a volume the reviews compare against, so decide it there. **Leave as is** means the
helper's share is too small to call it one.

**Decide related exercises together.** Labelling one press or push-up but not the next changes which swaps are offered,
as the last column shows. With the recommendations as given, two lists offer a different exercise: Bench Press suggests
Incline instead of Decline Bench Press, and Inverted Row suggests Smith Machine Row instead of Seated Cable Row.

The app has one Shoulders group. Labelling rows adds rear shoulder work to the same total as pressing, so a high
Shoulders count could hide that the front is doing all of it. That is the main reason to hold the rows for the review.

| Exercise | Would add | Recommendation | Why | Programs using it | Review volume a week | Swap suggestions |
|---|---|---|---|---|---|---|
| Romanian Deadlift | Back | **Add, with the Program review** | The spinal erectors hold the trunk against a heavy bar for the whole set. Stiff-Leg Deadlift and Good Morning already say so. | 5 | Back: Muscle Gain +1 to +5.5 (20 of 20 weeks), Fat Loss +1.5 to +3 (5 of 5 weeks), Glute Builder +1.5 to +3.5 (5 of 5 weeks) | New order for Conventional Deadlift, Trap Bar Deadlift, Sumo Deadlift, Good Morning, Back Extension. New first suggestion, Good Morning: Stiff-Leg Deadlift → Romanian Deadlift |
| Dumbbell Romanian Deadlift | Back | **Add, with the Program review** | The same hinge and the same hold, with less weight. It should match the barbell version. | 2 | No change | New order for Dumbbell Romanian Deadlift. New first suggestion, Dumbbell Romanian Deadlift: Romanian Deadlift → Stiff-Leg Deadlift |
| Bench Press | Shoulders | **Add, with the Program review** | The front shoulder brings the arm across and forward together with the chest. | 3 | Shoulders: Muscle Gain +1.5 to +2.5 (20 of 20 weeks) | No change |
| Dumbbell Press | Shoulders | **Add, with the Program review** | As the bench press, with a longer range at the bottom. | 2 | Shoulders: Fat Loss +1.5 (5 of 5 weeks), Glute Builder +1.5 (3 of 5 weeks) | No change |
| Push-Up | Shoulders | **Add, with the Program review** | The same press against the floor, with the arm at the same angle to the body. | 4 | No change | New order for Decline Push-Up. New first suggestion, Decline Push-Up: Incline Push-Up → Push-Up |
| Smith Machine Bench Press | Shoulders | **Add, with the Program review** | The same press on a fixed path. It needs less balance, not less front shoulder. | None | No change | No change |
| Decline Bench Press | Shoulders | **Leave as is** | Pressing toward the hips takes the front shoulder out more than any other press here. Chest and triceps describe it. | None | No change | New order for Decline Push-Up. Different exercise offered, Decline Push-Up: Bench Press → Decline Bench Press |
| Incline Push-Up | Shoulders | **Add, with the Program review** | Raised hands take load off, but it is still Push-Up’s press. Labelled apart from it, Knee Push-Up would first suggest the harder Push-Up. | None | No change | No change |
| Knee Push-Up | Shoulders | **Add, with the Program review** | The same movement as Push-Up with less body weight. The two should agree. | 2 | No change | New order for Decline Push-Up. New first suggestion, Decline Push-Up: Incline Push-Up → Knee Push-Up |
| Band Chest Press | Shoulders | **Add, with the Program review** | The same press. The band is hardest at the end, where the front shoulder still works. | 2 | No change | No change |
| Wall Push-Up | Shoulders | **Leave as is** | Too light for a set to mean shoulder work. A label would only inflate the count for beginners. | 1 | No change | New order for Wall Push-Up. New first suggestion, Wall Push-Up: Incline Push-Up → Decline Push-Up |
| Dumbbell Floor Press | Shoulders | **Add, with the Program review** | The floor removes the deepest part, so the triceps lead more, but the front shoulder still presses. The weakest of the ones to add. | None | No change | No change |
| Incline Bench Press | Shoulders | **Add, with the Program review** | The clearest case of the twelve: on an incline the arm rises in front of the body, which is the front shoulder’s own job. | 2 | Shoulders: Muscle Gain +2 to +2.5 (4 of 20 weeks) | New order for Decline Push-Up. Different exercise offered, Decline Push-Up: Bench Press → Incline Bench Press |
| Incline Dumbbell Press | Shoulders | **Add, with the Program review** | As the incline barbell press, with a longer range at the bottom. | 5 | Shoulders: Muscle Gain +1.5 to +4 (14 of 20 weeks), Fat Loss +1.5 to +3 (5 of 5 weeks), Glute Builder +1.5 to +3 (5 of 5 weeks) | New order for Decline Push-Up. Different exercise offered, Decline Push-Up: Bench Press → Incline Dumbbell Press |
| Trap Bar Deadlift | Quads | **Add** | Standing inside the bar allows a more upright trunk and more knee bend, so the quads share the lift. Sumo Deadlift already lists them. | 1 | No change | No change |
| Barbell Row | Rear Delts | **Add, with the Program review** | Bent over with the elbows out, the rear shoulder pulls the upper arm back together with the back. | 2 | Shoulders: Muscle Gain +1.5 to +3.5 (20 of 20 weeks) | No change |
| Dumbbell Row | Rear Delts | **Leave as is** | One arm, elbow close to the side: a lat pull first. The rear shoulder’s part is small. | 4 | Shoulders: Muscle Gain +1.5 (1 of 20 weeks), Fat Loss +1.5 (3 of 5 weeks), Glute Builder +1.5 (2 of 5 weeks) | No change |
| Machine Row | Rear Delts | **Add, with the Program review** | The same pull with support. The handle decides how much rear shoulder. | None | No change | No change |
| Seated Cable Row | Rear Delts | **Leave as is** | Usually done with a close handle and the elbows at the sides: a lat and mid-back pull. | 5 | Shoulders: Muscle Gain +1.5 to +3.5 (13 of 20 weeks), Fat Loss +1.5 to +3 (5 of 5 weeks), Glute Builder +1.5 to +3 (5 of 5 weeks) | No change |
| Single-Arm Cable Row | Rear Delts | **Leave as is** | As the one-arm dumbbell row. | 3 | Shoulders: Muscle Gain +1.5 (3 of 20 weeks), Fat Loss +1.5 (1 of 5 weeks) | No change |
| Chest-Supported Row | Rear Delts | **Add, with the Program review** | The pad takes the legs and lower back out, so the upper back and rear shoulder do the work. | 3 | Shoulders: Muscle Gain +1.5 to +2.5 (4 of 20 weeks), Fat Loss +1.5 (1 of 5 weeks) | No change |
| Chest-Supported Dumbbell Row | Rear Delts | **Add, with the Program review** | As the machine version, with free elbows. | 1 | Shoulders: Glute Builder +1.5 (1 of 5 weeks) | No change |
| T-Bar Row | Rear Delts | **Add, with the Program review** | The same pull. A narrow handle keeps the elbows in and lowers the rear shoulder’s share. | None | No change | No change |
| Pendlay Row | Rear Delts | **Add, with the Program review** | As the barbell row, from the floor each time, usually with the elbows wider. | None | No change | No change |
| Inverted Row | Rear Delts | **Add, with the Program review** | Pulling the chest to a bar with the elbows out works the rear shoulder with the upper back. | None | No change | No change |
| Smith Machine Row | Rear Delts | **Add, with the Program review** | As the barbell row on a fixed path. | None | No change | No change |
| Band Row | Rear Delts | **Add, with the Program review** | The band is hardest at the end of the pull, where the rear shoulder contributes most. | 2 | No change | No change |
| Dumbbell Bent-Over Row | Rear Delts | **Add, with the Program review** | Two dumbbells leave the elbows free to travel out, which brings the rear shoulder in. | None | No change | No change |
| Hanging Knee Raise | Hip Flexors | **Add** | Bent knees shorten the lever, but the hip flexors still lift the legs. | 3 | No change | No change |
| Hanging Leg Raise | Hip Flexors | **Add** | Lifting straight legs is hip flexion. The abs take over only when the pelvis curls up. | 3 | No change | No change |
| Lying Leg Raise | Hip Flexors | **Add** | The hip flexors lift the legs while the abs keep the back down. | 1 | No change | No change |
| Sit-Up | Hip Flexors | **Add** | After the first curl, the hip flexors bring the trunk the rest of the way up. | None | No change | No change |

## Exercises worth adding

Candidates for a later catalog release, each needing the usual instructions, equipment and coaching review:
Wrist Curl, Reverse Wrist Curl and Dead Hang for forearms; Neck Flexion and Neck Extension for the neck, in the
picker only and never placed in a Program automatically.

## Order with other catalog work

- The pending catalog release 4 (`supabase/pending/`) checks a fingerprint of all 187 rows before it runs. **Any
  label change applied first would make it stop.** Apply corrections after it.
- After a correction is live, refresh `benchmarks/exercise-fixtures.js` and the Program review baselines in the same
  pull request. Both are snapshots of these labels.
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
