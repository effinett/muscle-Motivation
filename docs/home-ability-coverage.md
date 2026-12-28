# Muscle Gain home workout review

Run `node benchmarks/home-ability-coverage.js` from the repository root. This offline audit uses the 13 stored p5_4 variants, the profile ability decoder and the session builder. It checks the eight combinations of three recorded abilities, 128 home kits, two through six training days, four durations, beginners with and without the starting ramp, and intermediates. The default test command does not run this longer audit.

On December 28 the audit evaluated 61,440 synthetic weeks and 245,760 sessions. No duration, equipment, unresolved exercise, duplicate or ability checks failed. Conditional movements appeared in the output for all three abilities. These are scenario counts, not members or observations of usage. The test does not cover other programs, advanced plans, live data, persistence or devices.

## Programming review

Run `node benchmarks/muscle-gain-home-matrix.js --json` for the existing comparison against gym plans with no recorded abilities. The full-volume run has 4,638 flagged weeks out of 5,120. The run with the beginner ramp has 4,714. The [approved revision comparison](adaptive-programs-phase4-rev4-proposal.md) already identifies the full-volume trade-offs.

- All 480 full-volume weeks above the absolute review thresholds involve 90-minute schedules on five or six days. Core work is three direct sets above the gym comparison in these weeks. The 64 weeks with additional chest flags are a subset, all six-day beginner schedules. Review those 64 first. The ramp run has 224 excess flags by week, all intermediate.
- Missing vertical pulling accounts for 2,880 weeks in each run. Equipment and demonstrated ability constrain eligibility. Preserve those checks when comparing alternatives.
- The full-volume run flags 1,152 weeks for hamstring volume relative to the gym comparison. The existing hard check found no home week without hamstring contribution. Compare these weeks against the approved short-session priorities before changing exercise slots.

The two runs overlap, and a week can trigger multiple checks. The gym comparison uses its existing duration rules. The ramp intentionally reduces beginner volume. This report changes no thresholds, exercise choices or set counts.

## Optional set comparison

Run `node benchmarks/home-volume-review.js` to reproduce a sensitivity check on copies of the 480 flagged weeks. It omits the optional Legs A hanging knee raise slot, including its fallback, and omits the Push B close-grip push-up slot only for the 64 weeks with the chest flag. The simulation selects the beginner plan when present. Editing only the general plan would miss the beginner version of Legs A.

For 416 weeks only core volume changed, down three direct sets. The remaining 64 weeks also lost three direct chest sets and three indirect triceps sets. All 64 had an adjustable bench. Both versions fit their selected durations and passed equipment checks. The indirect triceps change deserves review before any prescription decision. This comparison uses full volume and no recorded abilities. A proposed rule would need fresh validation across the entire matrix, including the ramp and ability combinations.
