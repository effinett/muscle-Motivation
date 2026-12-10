# Exercise catalog and movement similarity: preparatory findings

**Status: preparation, not the comprehensive QA-09/QA-10 audit.** Roadmap §10.17 schedules the
catalog coverage audit after adaptive Programs phase 4 sign-off and the unified movement-similarity
implementation after that sign-off and before phase 6. The owner approved the Phase 4 programming candidate on 2026-12-07; see `docs/catalog-qa09-first-pass.md`
for the subsequent fixture-based work. This note does not propose a production migration or authorize
media matching.

## Evidence and limits

The deterministic `benchmarks/exercise-fixtures.js` snapshot contains 177 catalog identities: 23
barbell, 33 dumbbell, 21 cable, 24 machine, 59 bodyweight, 11 band, 5 Smith and 1 kettlebell. These
are catalog equipment labels, not a count of equipment-free movements or comprehensive equipment
requirements. The snapshot omits instructions and tips and cannot establish current production contents;
release 2 documents the 177-row production state on 2026-12-05. A fresh read-only production snapshot
and fingerprint are necessary before release planning. Counts are inventory, not quality targets.

- **Band Chest Press:** the original catalog migration describes an anchored setup only, while existing
  home Program notes also describe wrapping the band behind the upper back. The owner approved #178's
  bands-only equipment direction. Release 3 must review accurate, safe instructions for both setups,
  including securing an anchor where used, and verify the current row before proposing a guarded edit.
- **Front Raise:** the snapshot contains one named Front Raise and no named front-raise variation. A
  lack of substitutes is not itself permission to recommend a different movement: review viable
  variations and their aliases, equipment and intent before proposing additions.
- **Calves and hamstrings:** eight named calf raises and four named leg curls exist in the snapshot;
  names alone cannot establish equivalence. Review knee position, loading, support, range, laterality,
  and hip position before assigning relationships. Hamstring Walkout's beginner classification also
  needs practical review; a database label is not proof of suitability for all beginners.
- **Requirements:** Bodyweight is a label, not an equipment guarantee. The roadmap already records 16
  of 59 bodyweight-tagged rows requiring equipment. Review the complete requirement alternatives and
  ability constraints, including setups with and without anchors, with the phase 6 shared requirement
  source rather than duplicating Program-specific rules.

## Design to validate after the gate

`exercise-core.js` already owns the shared, symmetric `classifySuitability`; Swap consumes it and the
adaptive engine uses it for slot review. Preserve its direct/close/related/not-replacement decisions,
intent and tracking safety, equipment filters, difficulty guard, and empty-result behavior. Add reviewed,
structured variant details at the shared source, with explicit unknown values rather than inferring
biomechanics from names. Within an already eligible suitability class, compare relevant movement details
before equipment; avoid a numerical score that allows a strong equipment match to cancel a material
movement mismatch. Whether an attribute applies depends on the family: bench angle, hinge style,
stance, grip and range cannot be blindly compared across unrelated families. Return interpretable
differences, keep deterministic ties, and avoid assuming an absent detail means identical movement.

The design must serve Swap and adaptive slot review **and option ordering** through the same contract;
verify each actual consumer rather than claiming inheritance from a shared classifier alone. Coach can
reuse it when its own roadmap phase permits. Review the catalog's actual movement families, including
calf raises and leg curls, before selecting dimensions and order. Exercise additions receive relationships
and the same validation as existing entries; no family should be declared complete from the fixture's
limited fields.

## Required audit and acceptance work

1. **Done 2026-12-10 (fingerprints only, owner-approved; `docs/catalog-replacement-pair-review.md`):** production
   MM1 matched the reference fixture exactly. After phase 4 sign-off, compare a fresh complete read-only catalog snapshot to the fixture, record its
   time and fingerprint, and inventory each row's identity, aliases, movement, intent, equipment options,
   instructions, difficulty, tracking and ability prerequisites. Check real duplicates and collisions;
   do not impose a catalog size target.
2. Review representative user needs across patterns, muscles, equipment and abilities for Programs,
   custom routines and Quick Sessions. Distinguish genuine missing movements from aliases, variants,
   and program-specific preferences. Document recommendations and unresolved coaching judgments.
3. Audit all relevant families and positive, negative and ambiguous replacement pairs. Test symmetry,
   missing data, equipment filtering, tracking, difficulty, intent, order and explainability; update
   golden lists and shared-intelligence benchmarks without weakening existing gates.
4. Prepare release 3 separately after owner review, including the Band Chest Press instruction correction,
   collision checks and guarded migration/recovery and isolated validation. Production application
   requires explicit approval. Gym Visual matching remains deferred until exercise requirements are final.
