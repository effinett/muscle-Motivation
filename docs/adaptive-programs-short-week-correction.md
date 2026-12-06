# Muscle Gain home short-week correction — draft for review

This proposal is not approved for activation or production application. It is based on revision 4
and the current 177-exercise fixture. Its 30-minute options deliberately reduce selected
per-session floors, without shortening prescribed rest. Longer sessions keep the base plans.

The absolute weekly hamstring check exposed two groups of failures: 128 three-day scenarios and
256 two-day scenarios at 30 minutes. The previous gym-relative check did not flag the latter
because the gym reference also had zero hamstring work.

## Example: beginner, dumbbells only, full volume

| Week | Session | Before | Proposed |
|---|---|---|---|
| 2 days | Full A | Goblet Squat 3, Floor Press 3, Bent-Over Row 3 (29:56) | Goblet Squat 2, Floor Press 2, Bent-Over Row 3, Romanian Deadlift 2 (28:03) |
| 2 days | Full B | Walking Lunge 2, Shoulder Press 3, Bent-Over Row 3, Dead Bug 2 (28:52) | unchanged |
| 3 days | Full A | Goblet Squat 3, Floor Press 3, Bent-Over Row 3 (29:56) | unchanged |
| 3 days | Full B | Walking Lunge 2, Shoulder Press 3, Bent-Over Row 3, Dead Bug 2 (28:52) | unchanged |
| 3 days | Full C | Goblet Squat 3, Floor Press 3, Bent-Over Row 3 (25:56) | Goblet Squat 2, Floor Press 3, Bent-Over Row 3, Hamstring Walkout 2 (27:30) |

In this example, the two-day week changes from 5 to 4 direct quad sets, 3 to 2 direct chest sets,
0 to 2 direct hamstring sets and 2.5 to 3 effective glute sets; back stays 6 and core stays 2.
The three-day week changes from 8 to 7 quad sets and 0 to 2 hamstring sets; chest stays 6, back 9,
and core 2. Calves remain zero in both before and after. These are catalog-based bookkeeping
estimates, not evidence that sets across exercises are physiologically interchangeable.

Both full-volume and beginner-ramp matrices pass 5,120/5,120 with the absolute hamstring check.
A separate check (`node benchmarks/muscle-gain-mixed-week.js`) of 40,960 two- and three-day,
mixed-length weeks, including the beginner ramp, found no session above the detailed estimate,
no zero hamstring week and no newly zero muscle group versus the previous plans; 28,560 weeks
already had zero modeled calf sets and 630 had zero core sets. The per-scenario magnitude and
recovery audit remains outstanding. The broad zero
coverage policy must therefore not be represented as solved, and these existing gaps need review.

The current fixture labels Hamstring Walkout **beginner** (Slider Leg Curl is intermediate),
correcting an earlier handoff note that reversed those labels. Metadata is not a fitness assessment:
the difficulty, movement instruction and progression for a beginner still need explicit review.

## Integration and approval gates

The stored plan now carries frequency- and length-specific overrides; the shared selector requires
a valid frequency when a short override could apply. The SQL payload test confirms these overrides
are serialized, but the isolated PostgreSQL access test and real Phase 6 caller are not yet proven.
Cross-session changes, alternate inventories, equipment and ability gates must be reviewed before
sign-off. No current production page consumes `adaptSession`; Phase 6
must pass the actual frequency and chosen length and must not silently fall back on missing data.

The proposed two-day week has only two direct chest sets. A hard nonzero check does not prove that
is enough for the Program's goal; owner/trainer review of the whole week, existing calf/core gaps and
all changed inventory cases is required. Do not apply p5_4, activate or merge on matrix success alone.
