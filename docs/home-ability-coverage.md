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

## Targeted 90-minute comparison

Run `node benchmarks/home-volume-trial.js` separately from the normal suite. It rebuilds the five- and six-day schedules from stored rows using all 128 equipment combinations, eight ability combinations and three experience/ramp states. Of 6,144 synthetic weeks, 3,840 triggered absolute excess review. Each of those weeks was rebuilt with only the flagged optional work adjusted. The other 2,304 weeks, including the whole beginner ramp sample, were left alone.

| Flagged weeks | Conditional change in the simulation | Weekly direct sets |
|---|---|---|
| 1,920 five-day | Keep two sets of the optional Legs A raise or fallback | Core 21 → 20 |
| 1,408 six-day | Omit that optional slot | Core 24 → 21 |
| 512 six-day beginner | Also omit the optional Push B close-grip push-up or fallback | Core 24 → 21 and chest 23 → 20 |

The last group lost three indirect triceps sets (24 → 21). No other direct or indirect muscle counts changed. All rebuilt weeks passed the checked constraints. No absolute excess flags remained and no new relative volume, movement coverage or recovery flag categories appeared within a week. Existing flags can persist. The six-day core count of 21 matches the gym reference, which is why the comparative check clears it even above 20.

These are internal review thresholds, not clinical limits or evidence of superior outcomes. Prefer the smaller five-day change to removing all three sets. Before implementation, review the six-day triceps trade-off and how to determine the week's actual volume with single-session overrides. Never apply a blanket cut to every 90-minute session. No prescription, published routine or threshold changed.
