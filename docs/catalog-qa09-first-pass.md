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
omits instructions, tips and complete equipment requirements. No production catalog was read during this initial pass; the separately authorized reference export is assessed below.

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

1. Use the separately approved, customer-free reference snapshot and manifest described below; re-check
   its provenance and hashes before further use. It records one time point and cannot establish future
   production drift or certify every equipment alternative.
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


## Authorized full-catalog reference: follow-up evidence

A separately owner-authorized, read-only MM1 export is preserved in private fixture PR #1 at commit
`d066c0974e59166301bcd73e5d1e4e4b4b4f42c8`. It is a connector-generated snapshot, not a byte-identical
`pg_dump`. Six independently read-only chunks reported identical full-table fingerprints; that is
strong consistency evidence, not a single shared transaction. Its manifest records 177 rows, the same
sorted-ID MD5 as the earlier fixture, and a newly captured rows MD5
`974c6fb21ff8d6ba0631aaa580d39a96`. No historical full-row digest for 177 rows exists, so no claim is
made that this is byte-identical to the lost historical reference. It is a point-in-time reference and
not a guarantee of present or future production contents. The fixture PR's independent review is
separate from this catalog-content review; do not treat these checks as Phase 5 certification.

Compared with the test fixture at `7350b1b`, all 177 identities are present and every field that the
fixture actually contains agrees. The export has nonempty instructions and tips for all 177 rows;
nonempty text does **not** establish that it is accurate or suitable. The shared lookup normalization
produces zero cross-identity exact-name-or-alias collisions. This does not assess fuzzy ambiguity,
missing aliases or semantic duplicates. The snapshot does not encode every setup alternative or ability
prerequisite as structured catalog metadata.

Specific observations for catalog-release-3 and trainer review, without reproducing the private rows:

- Band Chest Press describes only the anchored setup, confirming the documented instruction gap for the
  approved wrapped-band alternative. The correction needs reviewed wording for both options and its own
  guarded migration and approval.
- Hamstring Walkout describes the full bridge walkout and does not itself specify the short-range reset
  described in the Phase 4 investigation. The beginner Phase 4 candidate uses a separately authored
  dumbbell hinge; this catalog instruction observation does not reopen that approved programming.
- The catalog's existing Dumbbell Fly is bench-based. Existing Good Morning is barbell-based, and
  Single-Leg Romanian Deadlift is dumbbell-based. Whether distinct floor-fly or equipment-free hinge
  entries are justified remains a coaching and progression decision, not a name-only duplication check.
- Bodyweight Squat uses a fixed minimum-depth cue, which may not suit every person's range. Flag for
  trainer review of individualized, controlled range and knee/foot cueing; do not infer that a particular
  depth is safe or necessary for every customer. A simple text search marks 12 rows mentioning
  "parallel" and two mentioning cramps for manual review; it does **not** mean all are defective.
- Kettlebell Swing's own instructions describe a hip-driven, ballistic action. This reinforces the need
  to review its current shared “close” classification against a controlled dumbbell RDL for slot review;
  it does not prove the approved plans contain that replacement or prescribe a one-off rules exception.

Reproduce the aggregate checks without publishing catalog content:

```sh
node benchmarks/catalog-snapshot-review.js /path/to/private/exercises-rows.jsonl /path/to/app-at-7350b1b
```

For valid input the script prints counts, a file digest and field-difference counts rather than raw rows;
run it only in a private workspace and inspect logs before sharing. It checks the app's
actual lookup-key function and test-fixture projection; it is not a full schema, RLS, instruction-quality,
coaching, or production-drift audit. Independently review the complete catalog's instructions, abilities,
requirements, substitutions and all seven candidates before marking QA-09 complete.

## Next checkpoint: catalog copy, setup and model boundaries

The private 177-row snapshot was screened as a whole for missing fields, exact lookup collisions and
shared-model behavior. A subsequent initial pass read all 177 descriptions and tips; the per-exercise
coverage ledger is `docs/catalog-coaching-ledger.md`. This is **not** qualified trainer review. No private rows are reproduced here.

| Priority | Finding | Recommended review and boundary |
|---|---|---|
| High — equipment/copy | The Dumbbell Row catalog text describes bench bracing. The adaptive requirement table accepts dumbbells alone and documents knee bracing. | Confirm the movement and stable knee-supported setup with a trainer, then propose accurate instructions for all intentionally supported setups in release 3. Do not silently infer a bench is optional from its equipment label. This is a catalog-copy/requirement mismatch; it does not establish a defect in the approved Phase 4 workouts. |
| High — Band Chest Press | The reference describes an anchored band, while the owner approved anchored and wrapped setups. | Review clear instructions for both alternatives and consistent shared requirements. Release 3 requires its own approval; no production write is implied. |
| Medium — contradictory copy | Upright Row's instruction and tip describe different stopping heights; Front Raise uses different finish-height cues in the instruction and tip. | Have a trainer reconcile each description with its intended movement and a controlled, individual range. These are copy discrepancies, not evidence that one universal finish height is safe. |
| Medium — generalized coaching claim | Incline Treadmill Walk's tip discourages rail use without mentioning balance support. Trap Bar Deadlift's tip makes an unqualified comparative safety claim. | Review language for individual balance and experience, avoid universal safety claims, and distinguish safe support from relying on the rails as a performance cue. |
| Medium — knee and hip range | A text marker finds 12 rows mentioning “parallel”; it includes non-squat uses. The Bodyweight Squat wording itself states a fixed minimum depth. | Review actual meaning per row, comfort and control; the marker is a queue, not 12 defects. Avoid presenting one depth as mandatory for every user. |
| Medium — regression guidance | Hamstring Walkout's general catalog text lacks the short-range reset discussed in the Phase 4 review. | Review the catalog's own coaching text independently. The approved beginner Program uses a separately authored dumbbell hinge; do not reopen its programming on this observation. |
| Lower — training claim | Bicep Curl uses a broad claim that the lowering phase builds the most muscle. | Remove or qualify unsupported superiority claims during content review rather than inventing an outcome. |

The private snapshot is customer-free but still private. Only counts and brief findings are committed;
full text, credentials and source rows stay in the private workspace. A reasoned first pass of all 177 descriptions is now recorded in `docs/catalog-coaching-ledger.md`;
qualified trainer review of the complete catalog, including precise regression and safety wording, remains open.

### Exhaustive shared-model screen

The aggregate helper now evaluates every unordered pair at the checkpoint: 15,576 pairs (72 direct,
523 close, 227 related, 14,754 not replacements) with zero asymmetric *class or basis* results. This
checks class/basis symmetry for these inputs; it does not certify fitness quality, differences in
explanations, direction-specific difficulty, equipment availability or the accepted program.

For 89 of the 595 direct/close pairs, Swap rejects at least one direction through its additional gates;
the first reported reasons are 35 difficulty, 35 primary-muscle and 19 tracking. The calculation uses
`explain(a,b).rejectedBy || explain(b,a).rejectedBy`, so these are **first-reason counts**, not exhaustive
independent totals, and the pair counts include one-direction-only difficulty rejections. Such rejection
can be correct and should not be removed to make counts agree. It exposes an architectural distinction:
`reviewSlots` reads the shared suitability class while Swap also applies its own gates; authoring checks
must explicitly verify the appropriate consumer-specific tracking, difficulty, inventory and ability
requirements rather than assuming class alone enforces them. Audit real callers and authored slots before
claiming a user-visible defect. The swing/RDL case remains a separate intent-classification review.

### Model design for QA-02/QA-10

1. Preserve one shared, deterministic suitability classification, with intent and existing direct/close/
   related/not-replacement safeguards. Add reviewed, family-applicable variant details with explicit
   unknowns; do not treat absent metadata as an exact movement match.
2. For **already eligible** choices, compare reviewed movement variant before equipment, as directed by
   the roadmap. Define comparison and uncertainty semantics in reviewable data, then use a deterministic
   tie-break; do not let equipment or numerical weights compensate for a known meaningful mismatch.
3. Keep tracking, difficulty, equipment and ability checks where each caller has the relevant information.
   Specify and test the contract between shared classification, Swap eligibility, adaptive slot review,
   adaptive option ordering and future Coach instead of asserting that all already share the same gates.
4. Review all current families and candidate additions with positive, negative and unknown metadata cases;
   preserve reviewed empty results and approved authored plans. Update exercise benchmarks and Swap golden
   lists with the same PR. The rank-order change, any eligibility change and trainer review need independent
   review before Phase 6; catalog release 3 and its migration remain separately gated.
