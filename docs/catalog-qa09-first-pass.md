# QA-09 and movement similarity: first-pass evidence after Phase 4 approval

**2026-12-07 · Investigation, not a completed catalog audit.** The owner approved the Phase 4
programming candidate at `7350b1b`. This permits QA-09 documentation work and the shared QA-02/QA-10
model work under the roadmap. It does not approve catalog additions, publication, a migration, or
Gym Visual matching. Do not reopen the approved programming based on hypothetical model changes.

## What was inspected

The 177-row `benchmarks/exercise-fixtures.js` and the current `exercise-core.js`,
`exercise-substitution.js`, and `program-variants.js` at the programming checkpoint `7350b1b`, together
with the existing Program requirements survey. The fixture identifies the release-2 catalog as of
2026-12-05 and reports sorted-ID MD5 `5b195d9cc61eb986463bacab928227c8`; this is an identity-set
fingerprint, **not** a full-row integrity check or confirmation of today's production state. The fixture
omits instructions, tips and complete equipment requirements. No production catalog was read.

The fixture spans 13 movement-pattern labels, 24 primary-muscle labels and eight equipment labels.
These categories overlap and their counts do not establish movement quality or appropriate coverage.
Review covers Programs, custom routines and Quick Sessions; the Program survey is an input, not a
complete inventory of customer needs. `validateExerciseCatalog` returns zero errors and one duplicate
alias warning for Farmer Carry: `farmers walk` and `farmer's walk` normalize alike on the **same** row.
This warning alone does not show two catalog identities collide.

## Seven existing Program-survey candidates: review queue, not approved additions

| Candidate | Purpose | Questions before deciding |
|---|---|---|
| Band face pull | Home option for cable face pull | Anchor and band placement; whether action and intended emphasis are sufficiently similar; progressive resistance and shared requirements. |
| Band glute kickback | Home option for cable kickback | Ankle attachment and anchoring or safe self-anchoring; balance/support; differentiate hip extension from hip abduction. |
| Bodyweight donkey kick | Equipment-free glute work | Meaningful progression and movement intent; whether a separately authored use is better than claiming cable-equivalent loading. |
| Side-lying hip abduction | Equipment-free hip abduction | Distinguish from existing glute-extension movements; laterality, positioning, progression and accessibility. |
| Floor dumbbell fly | Dumbbell chest isolation without a bench | Controlled range, shoulder comfort and available loading; avoid presenting it as a press substitute. |
| Bodyweight good morning | Equipment-free hinge practice | Training stimulus and progression limits without external resistance; avoid representing it as equivalent to a loaded hinge. |
| Bodyweight single-leg RDL | Equipment-free unilateral hinge | Balance/support and beginner suitability; loading and progression limits; separate from bilateral loaded RDL. |

These are the seven already identified in `docs/program-exercise-requirements-survey.md`, not new
approval requests. For each, inspect full current rows and aliases, instructions, requirements, abilities,
all relevant movement relationships and potential duplicates; record a trainer's keep/add/restructure/limit
judgment. A viable exercise is not automatically a viable swap or an appropriate choice for every Program.

**Band Chest Press:** carry the owner's approved anchored-or-wrapped equipment direction into the release 3
review, and review accurate instructions for both setups against the actual current row. The fixture
cannot verify its instructions. Shared equipment alternatives and ability checks remain coordinated with
the Phase 6 picker gate; do not infer "no equipment" from the Bodyweight label.

## Shared similarity: current, reproducible observations

These samples were evaluated with `ExerciseIntelligence.classifySuitability` and
`ExerciseSubstitution.explain` against the checkpoint fixture. They are proposed review cases, not
fitness-equivalence assertions or a decision to weaken current gates.

| Source → candidate | Shared class and differences | Swap result | Review implication |
|---|---|---|---|
| Bench Press → Incline Bench Press | close; position | eligible, score 79 | Same equipment outweighs the different position under the current score. |
| Bench Press → Dumbbell Press | close; difficulty | eligible, score 71 | Compare angle before equipment **within the already eligible class**, as roadmap §10.16 directs. |
| Romanian Deadlift → Trap Bar Deadlift | close; emphasis | eligible, score 79 | Same equipment currently wins over movement emphasis. |
| Romanian Deadlift → Dumbbell Romanian Deadlift | close; difficulty | eligible, score 71 | A like hinge style should receive a reviewed movement comparison before equipment. |
| Seated → Standing Calf Raise | close; position | eligible | Review knee position, loading and support; position is not an interchangeability guarantee. |
| Lying → Seated Leg Curl | close; position | eligible | Review hip and knee position, loading and setup; avoid treating their class as identical stimulus. |
| Front Raise → Lateral Raise | not replacement; different isolation movement | rejected | Preserve the empty result unless the catalog gains a reviewed genuine option. |
| Cable Kickback → Single-Leg Glute Bridge | not replacement; compound versus isolation | rejected | Preserve this gate; similar target muscle alone is not equivalence. |
| Kettlebell Swing → Dumbbell Romanian Deadlift | close; same pattern, force and region | rejected on primary-muscle mismatch | The classifier defaults both to strength and does not distinguish explosive swing intent from a controlled hinge; slot review calls the classifier directly. Audit and regression-test this class before relying on it for new authored slots. This observation does **not** establish that the approved workouts use the pair. |

A ranking fix must retain one shared classifier, existing intent/eligibility/tracking/equipment/difficulty
safeguards and empty results, and must not treat missing variant data as a match. Family-appropriate,
reviewed movement dimensions should sort before equipment within a suitability tier; equipment remains
a hard eligibility filter where inventory is known. Extend explainability and golden cases for all
consumers, including adaptive slot review and option ordering; do not introduce another model just for
one surface. The swing observation needs a reviewed intent decision rather than a name-only exception
or an assumption about every possible swing prescription.

## Finish the audit

1. Obtain the separately approved, complete customer-free catalog snapshot and manifest described in
   `docs/adaptive-programs-reference-fixture-recovery.md`; compare schema, identities and full-row
   fingerprint before claiming current catalog coverage. A fixture-only review cannot check instructions,
   all equipment alternatives or current production drift.
2. Inventory every row's identity, normalized alias collisions across identities, primary/secondary
   muscles, pattern, movement intent, instructions, setup alternatives, progression and ability gates.
   Examine Program needs as well as custom and Quick Session use cases.
3. Review all meaningful families and the seven candidates above with a qualified trainer. Record the
   evidence, uncertainties, relationships and disposition; cover positive, negative and unknown cases.
4. Build the single QA-02/QA-10 model before Phase 6 with benchmark and golden-list changes in the same
   PR; validate the real consumers and every later exercise addition. Prepare release 3 separately only
   after its content and guarded migration have their own review and approval.
5. Finalize exercise requirements across all planned adaptive Programs and catalog release 3 before Gym
   Visual matching or procurement. No order or spending is authorized.
