# Muscle Gain gym duration tolerance review

Status: **review and proposal, no workout change approved**. Measured against the locked gym Routine
snapshot (`benchmarks/muscle-gain-duration-fixtures.js`, dated 2026-11-29), the current
`schedules.js`, and `WorkoutDuration.build` on `main` 1f3e193. This is a code-model calculation,
not a stopwatch measurement or a fresh production-data audit. The live gym estimator uses the
original model; the separate home evaluation also has a more detailed model, so do not mix them.

## Findings

The current default permits up to 120 seconds over the selected length. Of 80 scheduled session
occurrences across the 20 day-count/length cells (2–6 days × 30/45/60/90), **33 occurrences** in
11 cells exceed the chosen length: 16 at 30 minutes, 16 at 45, one at 60, none at 90. They
represent 21 distinct session/length combinations, because some sessions recur at several day
counts. The greatest modeled overrun is 120 seconds. These are estimates, not guarantees of a
person's actual elapsed time.

Setting the existing plan tolerance to zero and rebuilding with no other edits leaves **two
occurrences unable to fit**: Full A at 30 minutes in the two- and three-day weeks. The remaining
three-set squat, bench and row total 1,830 modeled seconds; all are essential and already at their
current floors. The current algorithm correctly reports `fits: false` rather than silently cutting
one. This shows why a global flag change is insufficient.

More concerning, automatically applying strict tolerance removes the only Romanian deadlift from
Full B at 30 minutes. Under the current effective-set classification, the two-day week changes from
2 to **0 hamstring effective sets** and glutes from 3.5 to 2.5. The three-day week falls from 4 to 2
hamstring effective sets. It also drops the 30-minute overhead press from Upper A in the four-day
week, among other changes. Counting model flags alone would hide those weekly consequences.

## Recommendation

Keep the current live plans unchanged until a purpose-built short-week review is complete. Design
the two- and three-day 30-minute gym weeks as complete weeks, explicitly evaluating muscle coverage,
recovery, exercise eligibility and reasonable rest against the user-selected length. Evaluate
whether the three-set **per-session** essential floors should become two sets in selected short
sessions, rather than treating the current number as a physiological requirement. Preserve weekly
coverage rather than assuming a removed set is unimportant. Review the 4–6 day weeks and 45-minute
changes separately; do not extrapolate the two-day result to every split.

Alternative: leave the two-minute tolerance in place and tell users the estimate may run over. That
would preserve current prescriptions but would differ from the strict-duration direction for future
Programs and revision 4; applying that direction to the live gym plan requires its own decision.
A global zero-tolerance switch is not recommended: it leaves Full A over target and
removes all modeled hamstring work in the two-day, 30-minute week. Neither alternative is an
approved change to live gym workouts.

Before proposing any production change, regenerate exact before/after exercises, sets, rest, seconds
and weekly direct/effective muscle totals for every affected cell; check mixed session lengths and
both the original and detailed timing assumptions, including warm-up and transitions. Add explicit
zero-coverage and duration regression checks. Validate actual timings and programming quality with
the owner; update the locked baseline only following explicit approval of the changed workouts.
Production data or schema changes, deployment and merge retain their existing approval gates.
