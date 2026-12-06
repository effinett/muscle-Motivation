# Practical workout duration — audit and validation proposal

The detailed estimator is a useful model, not a demonstrated wall-clock guarantee. A 29:58 estimate cannot responsibly be presented as reliably finishable in 30 minutes. Keep the strict modeled limit and prescribed rests; a practical reserve must be explicit and must not silently remove warm-ups or rest.

`workout-duration.js` currently counts a 5/6/7/8-minute warm-up by selected length; each rep set uses the midpoint of its rep range, 3.5 seconds per rep and 10 seconds setup per side; unilateral rows explicitly marked `per_side` include both sides and a 10-second switch. It counts prescribed rest between sets and 75 seconds per exercise as a changeover, plus explicit `setup_sec` for selected band setups. The 75 seconds also applies to the last exercise. These are assumptions, not observed timings. The warm-up total is not an exercise-specific warm-up prescription or proof that sufficient ramp sets fit.

Adjustable-dumbbell weight changes, initial setup, logging, interruptions, different rep tempos and accessibility needs are not separately measured. Logging and setup can overlap modeled rest and changeovers, so adding every activity's full time would double count. Per-side accuracy depends on correct row metadata. The conservative choice is to measure actual end-to-end time and its components before claiming a probability of finishing; use ranges and clearly identify user variability.

A practical planning sensitivity should compare reserves of **one, three and five minutes for a 30-minute selection**, with the resulting complete weeks and movement trade-offs shown to the owner. Three minutes is a provisional engineering scenario, not a study-derived threshold or a new rule; do not change the estimator, reduce rests or silently impose it on live workouts. A longer reserve may make essential movements infeasible and must return that constraint honestly. Evaluate comparable scenarios for longer sessions instead of assuming a constant percentage.

The [time-efficient resistance-training review](https://pubmed.ncbi.nlm.nih.gov/34125411/) discusses time-constrained training and distinguishes general and specific warm-ups; it does not validate a universal three-minute allowance. A [warm-up review](https://pubmed.ncbi.nlm.nih.gov/39864808/) likewise does not supply a buffer for this app. Neither source establishes a universal guarantee.

Before setting a default reserve, run timed observations using actual Train logging: beginners and intermediate users; fixed and adjustable dumbbells; bench, bands and anchor setup; unilateral work; different rep tempos; warm-up and ramp sets; and short and longer workouts. Measure time from start to completion, record timing components and overlap without personal health identifiers, and compare actual elapsed time with each modeled estimate. Report sample size, missing data, spread and upper-tail error; do not infer an individual guarantee from a small or unrepresentative sample. Preserve offline and privacy approvals, avoid collecting telemetry until its design is approved, and document the chosen margin and confidence. Phase 4 can compare authored plans and modeled sensitivity; integrated instrumentation belongs in the separately gated Phase 6 and offline work.

## Sensitivity of the current 30-minute draft

Run `node benchmarks/muscle-gain-programming-review.js --timing-sensitivity`. For each frequency this evaluates 512 weeks (128 dumbbell-based inventories × beginner/intermediate × ramp/full) using the existing detailed model. All 512 weeks fit the current 30-minute ceiling. The table counts weeks with **at least one existing session** exceeding the ceiling after subtracting the reserve; it does not rebuild the sessions and does not measure actual duration.

| Training days | 1-minute reserve | 3-minute reserve | 5-minute reserve |
|---:|---:|---:|---:|
| 2 | 512 | 512 | 512 |
| 3 | 512 | 512 | 512 |
| 4 | 512 | 512 | 512 |
| 5 | 512 | 512 | 512 |
| 6 | 336 | 476 | 512 |

All denominators are 512. A reserve would require re-authoring and comparing complete weeks, not merely relabeling the current plan. These figures are not evidence that a specific reserve guarantees completion.
