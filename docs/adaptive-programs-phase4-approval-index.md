# Phase 4 owner review index — draft, not approved

The reusable [fitness acceptance standard](fitness-programming-acceptance-standard.md) is owner-approved. The workouts, p5_4 and release are not yet approved. This index points to the exact candidate and unresolved decisions; it does not replace the underlying evidence. Review it again if any candidate or fingerprint changes.

## Workouts and trade-offs

- [Complete representative weeks](muscle-gain-representative-weeks.md) contain every session, set, repetition range, prescribed rest, modeled time and weekly direct/indirect totals for 2–6 days at 30/45/60/90 minutes in two representative kits. The effective number is a comparison heuristic, not measured activation. See in particular dumbbells-only 3×30, 5×45 and 6×30.
- [Programming review](muscle-gain-programming-review.md) explains the whole-week rationale, the owner-accepted five-day quad/calf trade subject to broader review, the final mixed-calf experiments, core bracing uncertainty, and the outstanding beginner walkout issue. The owner accepts the remaining mixed-duration calf omissions where static fixes compromise essential coverage, and core-zero configurations where reviewed compounds provide meaningful stabilization; that does not establish equivalence to direct core training. The gaps remain disclosed.
- [Revision 4 proposal](adaptive-programs-phase4-rev4-proposal.md) and [short-week correction](adaptive-programs-short-week-correction.md) record prior workout comparisons and rejected experiments. Earlier tables and percentage-based flags are historical context; the approved standard governs final judgment.
- [Practical timing audit](adaptive-programs-duration-audit.md) distinguishes detailed modeled duration from elapsed time. Sessions close to their modeled limit may take longer in practice; timed observations are a QA milestone before stronger claims.

## Evidence and conditions

At candidate `828beab` (later `a23a477` changes documentation only), both complete uniform matrices passed 5,120/5,120. The 40,960 two-/three-day mixed cases had no modeled overrun, newly zero group or zero hamstrings; 7,104 had zero catalog calf sets and 252 had zero catalog core sets. The separate compositional higher-frequency check passed 131,072 four-day, 524,288 five-day and 2,097,152 six-day weeks within its documented scope. These tests do not prove a person completed their workouts, recovered, can perform every movement, or finished in real time. The last complete `npm run verify` passed 3,791 tests with 14 skipped; nutrition 293/293, food 120 passed/5 skipped, exercise 241/241.

The pending generated p5_4 SHA-256 is `ab94510647bbc387c61d7a2bcc476554d22658e39190782b9b365bde5bfd37e7`. Its approval is separate. The 177-row fixture needed to validate it in an isolated database is not recovered; see [fixture recovery and proposed export](adaptive-programs-reference-fixture-recovery.md) and the [disposable PostgreSQL procedure](adaptive-programs-phase5-disposable-validation.md). No current p5_4 RLS validation is claimed.

Before requesting final programming approval, evaluate the dumbbell Romanian deadlift as a separately authored beginner alternative to the walkout in the complete week, including hinge volume, suitability, recovery, duration and progression identity. It is not an equivalent knee-flexion replacement. Validate the selected approach and review the broader configurations. Do not treat a trainer review, owner approval, CI result or this index as authorization for a migration, merge, deployment or activation.
