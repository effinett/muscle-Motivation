# Development takeover checkpoint — 2026-12-06

This is a partial investigation, not an approval or phase sign-off. It supplements the handoff in
PR #176; its observations are pinned to `main` 1f3e193 and the PR heads listed below.

## Continuation checkpoint: revision 4 experiments

Effi authorized implementation of the coverage correction and approved #178's equipment-rule
direction. The catalog release 3 audit must therefore assess and prepare instructions for both
the anchored and the band-behind-the-upper-back versions; the catalog data change still needs its
own approval. Gym Visual matching remains deferred.

Three exploratory changes were run in memory against the full-volume 5,120-case matrix at #177
head; none was saved to the product or migration, and these numbers are not a replacement for the
beginner-ramp matrix or the final comparison:

1. Cut Full B's Dead Bug before its Romanian deadlift and add two Dead Bug sets to Full C. All
   hard checks passed, but 42 weeks still had zero hamstring effective sets; core-coverage flags
   increased by 172, carry flags by 128, and core-volume flags by 44. Reject this candidate.
2. Replace Full C's Goblet Squat with three Dumbbell Romanian Deadlift sets and make the squat a
   length-plan addition. All hard checks passed and all 128 hamstring volume flags disappeared,
   but quad-volume flags increased by 512 and hamstring recovery flags by 256. Reject this
   unrestricted candidate; it changes longer sessions as well as 30-minute sessions.
3. Keep both Full C movements in the Routine, make the Romanian deadlift essential and trim the
   squat last. All hard checks passed and all 128 hamstring volume flags disappeared, but quad
   flags increased by 256, core-volume flags by 128, carry-coverage flags by 128, and hamstring
   recovery flags by 256. Reject this unrestricted candidate.

In the affected dumbbells-only Full C, the original essential floors are three sets each for
Goblet Squat, floor press and row. A two-set dumbbell Romanian deadlift with 90 seconds' rest
does not fit alongside these at 30 minutes under the current detailed estimator. Re-authoring
the 30-minute week may require a length-specific plan or another principled redistribution; do
not silently relax the existing floor or shorten the prescribed rest to make the matrix pass.
Verify the resulting behavior through the real adaptation and stored-plan paths, compare absolute
weekly muscle coverage including core and quads, and examine recovery flags as well as totals.
No candidate has yet satisfied all requirements; implementation and regeneration remain open.

## 30-minute purpose-built investigation (continued)

Owner direction: evaluate the whole short week and whether per-session floors can change, while
preserving longer workouts. In a **simulation only**, Full C's Goblet Squat floor was reduced from
three sets to two for the three-day, 30-minute case, with that reduction placed before removing its
hamstring-curl slot. No rest or eligibility rule changed. The dumbbells-only full-volume example:

| Session | Before | Candidate |
|---|---|---|
| Full A | Goblet Squat 3, Floor Press 3, Bent-Over Row 3 (29m56s) | unchanged |
| Full B | Walking Lunge 2, Shoulder Press 3, Bent-Over Row 3, Dead Bug 2 (28m52s) | unchanged |
| Full C | Goblet Squat 3, Floor Press 3, Bent-Over Row 3 (25m56s) | Goblet Squat 2, Floor Press 3, Bent-Over Row 3, Hamstring Walkout 2 (27m30s) |

In that example, weekly effective sets change: quads 8 → 7, hamstrings 0 → 2, glutes 4 → 4.5;
chest 6, back 9, shoulders 3 and core 2 are unchanged. Calves remain at zero in both; this is an
existing limitation, not a newly solved coverage guarantee. The metric is the existing weighted
catalog model, not a claim of physiological equivalence.

An in-memory override was exercised across both full matrices. Against their respective original
baselines, the only aggregate review-trigger changes were 128 fewer hamstring-volume and 128 fewer
isolation-coverage flags in each matrix. **The checks did not pass:** the unmodified matrix still
enforces the old three-set floor, yielding 4,992/5,120 full-volume and 4,928/5,120 ramp passes.
This is evidence for a possible deliberate, length-specific floor decision, not a validated fix.
The simulation used an in-process wrapper, not a persisted plan or the production storage path.
Before adoption, define and review a serialized short-length plan contract, update the independent
floor check to validate the applicable plan (never suppress other failures), assert absolute weekly
coverage and no newly zero groups, compare all per-cell volume and recovery including the ramp, and
verify the actual generated and stored plan. Re-run both matrices, tests and p5_4 regeneration.

The separate offline architecture audit is in **PR #180**; it recommends a narrowly scoped offline
resume/finish path and records current unchecked set-write errors, identity risks and approval gates.
An independent review confirmed the main findings and added race, expiry and rollback-compatibility
tests. The separate gym-duration review is in **PR #181**; an independent review reproduced its
counts. Both retain their owner approval gates. Do not duplicate them in this handoff PR.

Independent review of the short-week simulation identified additional requirements before adoption:
resolve a serialized length-specific plan **before** both stand-in mapping and the beginner ramp;
check mapped floors independently; prove the selector receives frequency and length for optional
sessions and round-trips through p5_4; test mixed-length weeks and frequency changes. Correction:
the fixture labels Hamstring Walkout beginner (Slider Leg Curl is intermediate); suitability and
progression for beginners nevertheless need an
explicit fitness review. Compare case-level changes, direct and weighted sets, recovery and unknown
metadata; aggregate trigger counts can conceal offsetting regressions. The existing example also
has zero calf sets, so a no-new-zero check alone is insufficient for a comprehensive coverage claim.

**Continuation:** draft **PR #182** targets #177 and contains the short-week code, regenerated
pending p5_4 and fingerprint, SQL-payload checks, and a mixed-length regression. The stronger
absolute check exposed another 256 two-day 30-minute weeks with zero hamstring work. Both uniform
matrices pass 5,120/5,120; 40,960 mixed-length weeks (including the ramp) have no hamstring gaps,
overruns, unknowns or newly zero muscle groups. Existing gaps remain: 28,560 mixed weeks have zero
modeled calf sets and 630 zero core sets. The two-day example reduces direct chest 3→2 and quads
5→4; an independent reviewer flagged this as a material programming trade-off requiring review.
Per-scenario volume and recovery review, beginner suitability, the actual Phase 6 caller and isolated
PostgreSQL test remain open (`psql` unavailable here). Do not merge, apply p5_4 or activate on matrix
success alone. Clean-copy verify: 3,783 pass, 14 live USDA tests skipped; eval 293/293, food 120 pass
and 5 skip, exercise 241/241.

Older PR merge-tree assessment against `main` 1f3e193: #159, #149, #144 and #131 merge cleanly;
#145 conflicts in ROADMAP and ROADMAP-HISTORY; #143 conflicts in ROADMAP, the Supabase README and a
migration-count test. A clean merge is not approval or proof that a PR is current. #143 changes the
live Advanced Muscle split and reports its database migration already applied; #131's guarded draft
predates the current catalog and requires fresh content and starting-state review. Do not apply,
merge or close either on this evidence alone.

## Current work

- #173 and #175 merged. #177 (`e4a8c70`) makes revision 4 the default and regenerates the Phase 4
  package and pending p5_4; its final coverage review remains open. The migration is not approved
  or applied. #178 (`e8cfe66`) proposes the Band Chest Press requirement correction; it is open.
- #174 (`3341904`) is open; matching is deferred. Its earlier review finding has a reported fix on
  the current head, but the outdated thread remains unresolved. #176 (`acdeaee`) is open and its
  handoff predates #177 and #178.
- QA-11 and the QA-02 wording fix merged as #168 and #169. Do not repeat them. The catalog audit,
  shared movement model, offline architecture audit and TX-1 proposal remain to be completed.
- Phase 5 applications remain individually approval-gated; p5_3 also needs security review. The
  gym Muscle Gain duration review remains outstanding. No production changes are authorized here.

## Revision 4 coverage review

**Hold #177 for correction and renewed review.** Its own matrix identifies 128 of 5,120 full-volume
weeks with no effective hamstring sets: three days, 30 minutes, without sliders. In the documented
dumbbells-only Full C example, strict trimming drops both Hamstring Walkout sets while retaining
three sets each of squat, floor press and row; the other two days have no surviving hinge. A ratio
flag against the gym week is not an adequate substitute for an absolute weekly coverage invariant.

Candidate direction: re-author the affected three-day short week to reserve time for a suitable
hamstring movement, redistributing existing sets across sessions and reducing redundant work as
needed. Evaluate a dumbbell Romanian deadlift in a full-body session and the walkout when suitable;
do not treat them as interchangeable without reviewing loading, experience and equipment. Preserve
all essential movement floors, prescribed rest and the strict detailed estimate. This is a proposal,
not an asserted tested solution: quantify the exact set trade-offs and check all equipment, ability
and beginner-ramp combinations before selecting it. Add a hard weekly zero-coverage check where a
viable movement exists; keep honest equipment limitations explicit rather than inventing substitutes.
Rerun both 5,120-case matrices, examine all affected muscle and movement coverage, regenerate the
review documents and p5_4, and re-run the isolated storage checks before seeking final sign-off.

## Independent #178 review

The patch adds bands alone as an alternative in the existing any-of/all-of requirement contract;
`canPerform` accepts either alternative and still rejects missing bands. Its tests cover the four
stated inventory cases. The published page's wrapped-band instructions support the chosen direction;
the catalog's anchored-only instructions remain a documented inconsistency to resolve before that
catalog instruction is presented for the unanchored version. No code defect identified in this
limited review; no production catalog change or merge is authorized. Review the current head again
if the shared requirements contract or planned consumer changes.

## Older open PRs

All six have successful historical `verify` runs on their current heads, not proof against current
main. #159 is a broad food validation/quarantine change and needs a fresh review and integration
assessment; #149 is the WhatsApp prefill; #145 records workout-length scope that may now be
superseded by the current roadmap and implementation; #144 is iOS Chrome install guidance; #143
contains schedule wiring for an already-applied migration and needs special attention to live-member
effects; #131 is an unapplied, explicitly held Home Fat Loss draft with stale pinned counts and
content assumptions. None has been merged or closed by this audit. Recheck current conflicts,
equivalence and owner decisions before disposition; don't infer that an old green run makes it ready.

## Audit starting points and remaining evidence

- The existing all-Program survey is a preliminary 177-exercise snapshot with 27 distinct gaps and
  seven candidates. QA-09 must additionally cover custom Routines and Quick Sessions, and evaluate
  quality, equipment, progression and redundancy; do not count the survey as the comprehensive audit.
- QA-02/QA-10 require one shared movement model, with variant details above equipment within an
  eligibility tier, existing safeguards unchanged, and benchmark and Swap golden-list updates.
  The model follows Phase 4 sign-off and precedes phase 6; do not duplicate the existing resolver.
- QA-12: `sw-policy.js` and `sw-runtime.js` currently exclude HTML, scripts, API and user data from
  the static cache; the documented offline-reopen failure is therefore consistent with the design.
  `workout.html` stores timer metadata locally, but this observation alone does not prove durable
  offline set writes, completion or sync. Audit auth, local persistence, conflict/idempotency,
  privacy, eviction and update lifecycle before recommending a design. Cache-policy changes need
  separate owner approval.
- TX-1 must examine Home, Train, Program pages, history, custom Routines and Quick Sessions for free,
  individual-purchase and membership access. Preserve education and coordinate controls with adaptive
  phase 6; TX-2 requires separate design approval. The full audit and cohesive proposal are outstanding.

GitHub Actions `verify` was successful for the then-current heads of all ten open PRs on 2026-12-06.
Only #174 had a review thread; it was outdated and unresolved. This checkpoint does not constitute a
complete code review, a local verification run, or confirmation of present mergeability.

## Subsequent checkpoint: weekly fitness review (2026-12-06)

- Draft #182 head `e824dad`: adds a two-day/30-minute Full B press, reducing one shoulder and one back set; regenerates p5_4 (SHA-256 `f62c94a08ef9312efff4032ef57897c1ecd75a2c577ea79128dd6f8783b0ae92`), and adds `docs/muscle-gain-programming-review.md` and reproducible `docs/muscle-gain-representative-weeks.md`. The new stored `routineAdd` is applied before equipment/ability gating; Phase 6 has no production caller yet.
- Matrices: 5,120/5,120 full-volume and 5,120/5,120 ramp. Mixed weeks: 40,960; no zero hamstring, newly zero muscle, or modeled overrun; 28,560 pre-existing zero-calf and 378 zero-core modeled weeks. Local clean `npm run verify`: 3,785 tests pass, 14 skip; nutrition 293/293, food 120 pass/5 skip, exercise 241/241. SQL payload exercised by JS but isolated PostgreSQL/RLS and real integration not yet validated.
- Independent review: low-volume two-day candidate is plausible, not proven optimal. All tested 2–6 day 30-minute cells have zero catalog-counted calf work; mixed-duration two-day weeks may have only two chest sets; beginner Hamstring Walkout suitability, equipment/ability edge cases and recovery need further examination. Indirect 0.5 weighting is a heuristic, and absence of catalog core metadata does not prove absent bracing. Do not call programming balanced or approve p5_4 on matrix results alone. Do not change unaffected longer workouts without authorization.
- Draft #183 (`313f622`) inventories the available fixture, prepares the catalog audit and movement-similarity design, and records wrapped-band chest press instructions; it is not a complete fresh-production catalog audit. Respect QA-09 and roadmap gates. Draft #184 (`e257d27`) proposes Training Experience Redesign after code/document review; device validation and TX-2 approval remain open. #180 offline and #181 gym-duration audits remain independent; neither implements its findings.
- Older PR dispositions: #159 needs renewed false-rejection and integration review; #149 needs present-day behavior/intent verification; #145 requires selective reconciliation of gap checks, advanced/fat-loss schedules and progression, not wholesale adoption of old tolerance; #144 needs real iPhone Chrome testing; #143 requires read-only verification of claimed prior DB application, member resync and length; #131 needs a fresh migration/dry run and explicit approval. All were open at last review; refresh their live status before acting.
- Next: design and compare complete 30-minute weeks including calves and mixed lengths without removing another essential stimulus; validate appropriate rests, ability/equipment and beginner suitability; re-run both complete matrices and mixed cases. Finish whole-week fitness review before isolated storage validation and Phase 6 integration, and obtain final workout/p5_4 approval separately. Keep #182 draft. No production data writes, merges, deployments, activation, publication or spending without approval; Gym Visual remains deferred.

## Subsequent checkpoint: direct calf work (2026-12-06)

- Draft #182 head `91bed9f` includes +2 calf sets in the uniform two-, three-, four- and five-day 30-minute weeks. For two days it trades one back set; for three days it trades one back set in 2,048 tested inventory/experience/ramp/pull-ability cases and also one quad set in 768. Four/five-day Lower B retains two calf sets without reducing other modeled direct or indirect work in 1,024 checked cases. One variant estimates 29:58; modeled duration is not a real-world timing guarantee.
- Complete uniform matrices each 5,120/5,120; two-/three-day mixed matrix 40,960 weeks with no new zero, zero hamstrings, or over-limit estimate; 21,312 existing zero-calf and 378 zero-core modeled weeks. Six-day 30-minute weeks and some mixed lengths still omit direct calves; some mixed two-day weeks have only two chest sets. Three-day short weeks still have 84/512 core-zero modeled cases. Walkout beginner suitability, real-world timing, full mixed-week planning, broader recovery, isolated PostgreSQL/RLS and Phase 6 remain open. Do not claim programming complete or approve p5_4 yet.
- Latest pending p5_4 SHA-256 `a82e0aeb8619f8f8634a53cfbd6fe07a585a93752ffeb43a389da5f35d922390`. Clean local verify: 3,787 pass, 14 skipped; nutrition 293/293, food 120 pass/5 skipped, exercise 241/241. No production migration or activation.
- Independent #159 audit of current head `067896f58e85707ec6d663a55e941a02c513dc84`: future GTIN quarantine entries are not enforced consistently through the USDA/Open Food Facts barcode paths (the current list only has a USDA ID); a synthetic plausible alcohol-containing panel with missing alcohol is rejected, with real-world frequency unverified. Keep open pending end-to-end barcode quarantine tests, representative missing-alcohol corpus and fresh integration review.
- An in-memory six-day Legs B experiment adds calf sets while reducing one squat set and retaining hamstring work; it is uncommitted and requires independent review, full-week trade-off and complete matrix validation before adoption. No other longer workouts were intentionally changed. Gym Visual remains deferred.

## Subsequent checkpoint: six-day short candidate (2026-12-06)

- Draft #182 head `103aec1` now includes the independently reviewed six-day Legs B candidate: +2 calf sets, −1 direct quad set (six to five in the reviewed beginner week), and retained hamstrings. All 512 inventory/experience/ramp variants fit; reviewed Legs B estimates 26:11–28:05. The same example has 12 direct shoulder sets, so equal nonzero coverage alone is not balanced programming. Recovery, beginner walkout and mixed-length weeks remain open. Uniform 30-minute weeks from 2–6 days all have direct calves in the 512 cases per cell; this says nothing about bodyweight-only inventories.
- Both full matrices passed 5,120/5,120; mixed 2/3-day check still 40,960, with 21,312 existing calf-zero and 378 core-zero cases. Clean verify: 3,788 passed, 14 skipped; nutrition 293/293, food 120 pass/5 skipped, exercise 241/241. p5_4 SHA-256 `559a337d771713ac409dfd194577d363dc22652038b3eebe0fa143700a8df645`. Isolated database/RLS and future caller integration remain unverified and gated.
- Priority next: design and validate mixed-length weekly allocation while preserving longer sessions; assess realistic timing margins and six-day balance/recovery; inspect all candidate substitutions and suitability, especially Hamstring Walkout. Keep draft and existing approval gates.

## Subsequent checkpoint: history-aware design and fitness refinement (2026-12-06)

- Draft #182 head `1a9a689`: `docs/adaptive-programs-history-aware-design.md` compares static with a bounded, deterministic, authored-slot selector and maps Phase 4, separately approved future Phase 6/R14, offline reliability and RLS dependencies. Confirmed working sets count rather than targets; incomplete/conflicting history falls back to static and never proves recovery. Workout date is start date, set creation is not completion: late/unfinished/edited sessions can make recency unknown and must prohibit history-driven additions/substitutions. Snapshot/resume stability, rolling local dates, identity, suitability and exercise progression are explicit.
- `docs/adaptive-programs-duration-audit.md` audits warm-up, unilateral work, rest, setup, changeovers and logging, and proposes 1/3/5-minute sensitivity rather than claiming an evidence-based universal reserve. Independent review identified insufficient timestamp information for safe recovery decisions. Bench variant estimates 29:58; real-world timing calibration remains necessary.
- Six-day 30-minute Legs B refinement restores one squat set by reducing glute-bridge work from three direct sets to two, retaining two calf and hamstring sets. Across the checked 512 inventory/experience/ramp cases the week has six direct quad and two direct glute sets; glute secondary counts are heuristic, not equivalent-dose proof. Intermediate example still has 14 shoulder and 12 back sets; whole-week recovery/balance review remains. 45/60 calf omission arises because an over-length initial routine enters trim-only mode, so reordering additions does not help. An exploratory authored calf slot caused meaningful chest/quad or hamstring losses and was not shipped. Walkout beginner regression needs trainer review; bridge is not an equivalent dynamic knee curl.
- Full matrices 5,120/5,120 each; 40,960 mixed weeks: no modeled overrun/new zero/zero hamstrings, 21,312 existing zero-calf and 378 zero-core cases. Clean verify 3,788 pass, 14 skip; nutrition 293/293, food 120 pass/5 skip, exercise 241/241. p5_4 SHA-256 `ac661589fef2a596c77785163b1ef324af41a2a354eed25c199347c619494385`. Isolated PostgreSQL/RLS validation still needs a disposable environment with Supabase roles/auth-compatible claims and representative schema; no local psql/Docker/Podman was found. Do not use production.
- Draft #185 (based on #159) reproduces GTIN quarantine bypass and a synthetic missing-alcohol/unit false-rejection risk as three expected-failure TODO tests; full verify 3,630 passed, 14 skipped, 3 TODO. Current quarantine has no GTIN entry. Hold #159 pending fixes and verified alcohol fixtures, not blanket relaxation.
- Gym Visual bulk procurement remains the explicit 5.1.6-L milestone, after every planned adaptive Program's exercise requirements, full QA-09 audit and approved catalog release 3 are finalized; matching and expenditure remain deferred and individually gated. #182 remains draft; no production writes, migrations, deployment, publication, activation, merges or spending authorized.

## Timing sensitivity checkpoint (2026-12-06)

Draft #182 head `aa9b3e2` adds reproducible `--timing-sensitivity` analysis. All current 2–5 day 30-minute weeks (512 per frequency) contain at least one session estimated above 29 minutes; for six days, 336/512 do. With three-minute reserve the counts are 512/512 for 2–5 days and 476/512 for six days. These inspect existing sessions, not re-authored plans or observed completion times. Any reserve requires re-authoring and fitness comparison; 1/3/5 minutes are sensitivity scenarios, not validated guarantees. Clean verify remains 3,788 passed, 14 skipped; nutrition 293/293, food 120 pass/5 skipped, exercise 241/241. Existing gates remain unchanged.

## Static pilot acceptance and longer-duration checkpoint

- Draft #182 head `ef2ca04`: owner approved static authored plans first; bounded history-aware adaptation is explicitly deferred and an input to Muscle AI, not an initial Adaptive Programs release prerequisite. `docs/fitness-programming-acceptance-standard.md` sets release criteria without arbitrary gym percentages; `docs/development-workstream-status.md` consolidates critical path and older PR status. Timed workout observations are an explicit QA milestone before stronger wall-clock claims; no universal buffer is imposed.
- The affected 45/60-minute 2- and 3-day sessions and 4-day 45-minute Lower B now include calf work; all uniform cells have nonzero direct calves in 512 inventory/experience/ramp cases each. The two-day 45-minute example trades lateral raises, the 60-minute example trades a redundant row; three-day preserves farmer carry and hamstring work, often trading row/rear-delt work. Four-day 45-minute Lower B loses a quad set in 384/512 cases, including some already covered by Lower A. The mixed case comparison versus prior draft preserves modeled chest/hamstring/core/quad/glute totals but lowers back, shoulders or indirect biceps in some cases; see `muscle-gain-programming-review.md`. This is not final fitness approval.
- Matrix full/ramp: 5,120/5,120 each; 40,960 two-/three-day mixed weeks have no new zero, no modeled overrun or zero hamstrings; 7,104 calf-zero and 252 catalog-core-zero mixed weeks remain, compared with 21,312 and 378 previously. Short-range walkout and reset cue added, but individual beginner suitability and a genuinely feasible regression remain for trainer/owner review; it is not established by a label. Selector now requires valid frequency for applicable 45/60 overrides as well as 30; Phase 6 must pass it.
- Local clean verify: 3,790 tests passed, 14 skipped; nutrition 293/293, food 120 pass/5 skip, exercise 241/241. Generated p5_4 SHA-256 `852b25630e0a2c0716eea410c719e933cbfcf50e631722393160de361b848c4a`. `docs/adaptive-programs-phase5-disposable-validation.md` gives PostgreSQL 17.6 commands and roles, but the verified customer-free 177-row fixture and manifest needed by the harness remain missing; no current DB/RLS run has passed.
- Nutrition #185 latest checkpoint fixes quarantine and has green verify, but independent reviews found OFF serving enrichment ordering, partial Quick Log writes and malformed barcode response handling; follow-up is underway. Unstored historic OFF GTINs and missing-alcohol heuristic require explicit disposition. No merge.

## Mixed-frequency and nutrition review checkpoint

- Draft #182 head `828beab` adds a compositional mixed-duration check: 131,072 four-day, 524,288 five-day and 2,097,152 six-day weeks, each across the documented dumbbell inventories, beginner/intermediate and ramp/full states. No modeled session exceeds the limit, has unknown catalog metadata, or has a zero modeled muscle group. This additive coverage/time check is not a recovery, ability, suitability or actual-completion test; a parity test checks additive totals against whole-week evaluation.
- To address 32,768 recurring five-day mixed weeks with no modeled calves, the 5-day 45-minute Lower B retains two calf sets. Of 131,072 mixed weeks with that session selected, 98,304 already had calves elsewhere; in 73,728 of those, the override also reduces a quad set. The intermediate dumbbells-only 5×45 example retains 12 direct quad sets and gains four calf sets. This is a real static trade-off for owner/trainer review, not an individualized decision. Other mixed-week reductions and beginner walkout uncertainty remain in the programming review.
- Both complete uniform matrices 5,120/5,120; mixed 2/3-day matrix 40,960 with no new zero, 7,104 prior calf-zero and 252 catalog-core-zero cases. `npm run verify` clean: 3,791 pass, 14 skip; nutrition 293/293, food 120 pass/5 skip, exercise 241/241. Pending p5_4 SHA-256 `ab94510647bbc387c61d7a2bcc476554d22658e39190782b9b365bde5bfd37e7`. Isolated DB still blocked on verified fixture/manifest and no production is to be used.
- Draft #185 head `6850342` fixes reviewed identity, cache, Quick Log partial-write, malformed USDA and bounded OFF serving-enrichment issues; fresh independent review found no further blocker in its focused scope (55 targeted tests). Full verify 3,644 pass, 14 skip. Material limits: four-hit enrichment cap and one-hour memo after transient lookup failure, alcohol plausibility uncertainty/gram-serving false rejection, missing GTIN for historical OFF definitions, and barcode unavailability on partial USDA failure. Representative labeled-food validation and disposition remain; no merge.

## Owner-approved framework and final targeted review checkpoint

- Draft #182 head `a23a477`: owner approved the reusable fitness standard and accepted the five-day quad/calf trade in principle, subject to balance. The existing 5×45 dumbbell example retains 12 direct quad and four calf sets. Do not claim universal balance from one example.
- Final static calf experiments were not adopted: the two-day 30-minute repair loses one back set in every 8,192 cases; the three-day 90-minute repair loses one quad set in 1,064 of 2,048 cases, including already-covered weeks. Existing 7,104 mixed calf-zero and 252 catalog core-zero cases remain. The latter include loaded squats/split squats and plausible unquantified bracing, not assured direct core stimulus. The tested direct-core alternative reduced back/shoulders in some cases. See `docs/muscle-gain-programming-review.md`.
- Existing short-range walkout with hip resets is a same-movement regression but is not proven feasible for every beginner; no clearly easier equipment-free curl meets current shared suitability rules. A hinge is a different movement. Trainer review and an honest approach when the regression cannot be performed remain release-relevant. Do not call Phase 4 approved or fully resolved.
- `docs/adaptive-programs-reference-fixture-recovery.md` records that the verified 177-row `d8` dump and full manifest were not found in searched local locations. Prior Claude environment and PostgreSQL 17.6 capabilities remain unverified. It prepares a narrowly scoped, consistent-snapshot, catalog-only read-only reference export for separate explicit approval; no production access or export occurred. Latest p5_4 fingerprint and last full matrix/verify results are unchanged from the preceding checkpoint.
- Draft #185 `e6f02b8` adds source-backed constructed label cases, including beer, spirits, high fiber and legacy identity limitations; verify 3,646 pass, 14 skip. Independent review then found `nutrition.js` fails open if its quarantine module is missing, potentially exposing quarantined saved foods. A fix and tests are being investigated. The tests are not complete raw upstream payloads or physical-label verification. Integration against current main and independent review remain required before disposition of #159/#185. No merge.

## Continued review checkpoint

- #182 `beb082d` adds `docs/adaptive-programs-phase4-approval-index.md`, linking the representative workouts, trade-offs, timing, validation and pending fingerprint. This is a draft index, not approval; the trainer review of beginner walkout and the remaining mixed-duration limitations remain open.
- #185 `d893d0a` adds missing-quarantine-module fail-closed behavior and targeted tests; its local full verify passed 3,651 tests, 14 skipped. In a disposable local integration, current main `1f3e193` plus that head merged without textual conflicts and passed 3,822 tests, 14 skipped, nutrition 293/293, food 120 pass/5 skip, exercise 241/241. No branch was merged to main.
- Independent review subsequently found a further **release blocker**: editing a historical quarantined external log can upsert a reusable manual food without external identity, bypassing quarantine. A regression and fix are being developed; the passing integration tested the previous head and must be repeated against the final candidate. The current manual-edit test stubs away the offending upsert. Semantic review noted `Live` language in PR-added AGENTS/architecture documentation despite the work still being unmerged; reconcile status honestly. Continue to hold #159 and #185.

## Nutrition correction and integration checkpoint

- Draft #185 head `eb51072` addresses the historical edit identity bypass, safe replacement linkage, renamed quarantine favorites and missing-module behavior; independent rereview found no remaining blocker in that fix. The real modal path, mocked DB, manual controls and missing-module cases have regression coverage. The prior production correction report is explicitly unverified, and docs identify these changes as unmerged.
- Repeated isolated integration against GitHub main `1f3e193` and #185 `eb51072`: no textual conflicts, staged tree `02671af350c65ad335afbb59fb3bbb8a8543f85c`; `npm run verify` passed 3,825 tests, 14 skipped; nutrition 293/293, strict food 120 pass/5 fixture-only skip, exercise 241/241. No commit or merge to main. This validates a local combined tree, not a main-targeted PR's CI or actual browser script-load behavior. Remaining label, source-identity and alcohol limitations remain disclosed; owner approval and integration/PR sequencing are still required.
- #182 `f9bea57` refreshes workstream status; programming and p5_4 fingerprints are unchanged. The previous Phase 4 and storage blockers remain; no production actions authorized.

## Owner fitness decisions and combined nutrition integration

- Owner accepts the five-day quad/calf trade subject to broader review, mixed-duration calf omissions where static fixes compromise essential coverage, and reviewed core-zero weeks with meaningful compound trunk stabilization without asserting equivalence to direct core. Recorded on #182 `a8a4392`. A beginner-specific, separately authored dumbbell RDL approach is under implementation and has not passed the release matrices or been approved. It must not relabel a hinge as an equivalent curl, duplicate a pre-existing RDL, change unaffected intermediate sessions, or silently overdo consecutive hinges.
- #182 `589ef8d` prepares the one-time read-only MM1 `public.exercises` export proposal. No Supabase connector or PostgreSQL client is available here, so current source identity, complete customer-free inventory, role/RLS visibility and actual catalog version remain unverified. The proposed private destination is not yet verified or Git-ignored, and durable cross-session/cloud storage remains to be chosen. No export was authorized or performed. Obtain explicit approval only after these details are confirmed.
- #185 was retargeted to main as the combined #159/#185 draft; #159 must not be merged separately. At `b5f8c95`, CI and local combined verify passed (3,825 tests, 14 skipped). Fresh independent review found a padded GTIN `food_key` quarantine mismatch and ongoing loss of OFF GTIN identity for newly logged/reusable foods, not just historical records. A canonicalization fix is in progress; the OFF issue needs a complete schema-safe solution or explicit unresolved disposition. Do not call the exact combined head clean or request merge approval until final independent review and current-head verification.

## Beginner programming and nutrition review checkpoint

- #182 `7350b1b` contains a separately authored beginner RDL plan in the existing JSON length-plan payload, leaving intermediate/gym plans unchanged and never treating a hinge as an equivalent curl. The 3-day beginner plan omits Full B's nonessential hinge to avoid prescribing it in all three sessions. Independent review found no demonstrated code blocker; beginner plans omit dynamic knee-flexion, 3×30 has a modest two direct hamstring sets, real calendar spacing is not enforced, and practical timing remains unmeasured. Representative weeks and complete trade-offs are in the approval index and `docs/muscle-gain-beginner-representative-weeks.md`.
- Both uniform matrices passed 5,120/5,120; mixed 2–3-day 40,960 and higher-frequency 131,072 / 524,288 / 2,097,152 checks passed their documented modeled invariants. Independent payload tests 13/13. Clean no-secret `npm run verify` passed 3,793 tests, 14 skipped; optional live USDA calls in the original environment returned 502. New p5_4 SHA-256 `1b5bfc1325df176afe33e5b236da9adb464be95de9d81c2a04225050ff1e5b35` is pending approval and isolated RLS validation. Phase 4 remains draft and requires final owner programming approval.
- Combined draft #185 head `c42a5f0` fixes padded GTIN matching, preserves new OFF identity through log/replay/favorite paths, and addresses independent review findings around USDA saved chips, renamed OFF favorites, and incomplete raw panels. A fresh independent rereview of those fixes found no blocker. GitHub `verify` passed; author reports 3,834 tests, 14 skipped, nutrition 293/293, strict food 120 pass/5 skip, exercise 241/241. New OFF foods use log-based recents/favorites rather than foods-table quick-add chips; historic identity-free records cannot be repaired by guessing. Current deployed schema constraints, policies and triggers require read-only confirmation, followed by authenticated isolated storage validation, before release. #159 must not be merged separately; neither PR is approved for merge.

## Owner-approved Phase 4 and Cloud database handoff

- On 2026-12-07 the owner approved the Phase 4 fitness programming at `7350b1b`, including documented beginner hamstring and knee-flexion, short-duration volume and mixed-duration trade-offs. Do not reopen those decisions unless subsequent validation identifies a material deficiency. Approval does not authorize merge, p5_4 application, publication or activation.
- #182 `3b31821` records the decision in the roadmap, history and approval package and adds `docs/cloud-database-validation-handoff.md`. The #182 PR description was updated. The handoff lists the exact eight migration/recovery hashes, fixture source/manifest requirements, disposable PostgreSQL prerequisites and commands, and combined #185 schema, RLS, trigger and authenticated persistence checks. The approved programming and generated p5_4 are unchanged.
- No MM1 export is authorized. Confirm the actual source, customer-free inventory, catalog version, read-only privileges and secure durable destination, then request separate explicit export approval. A local or Cloud environment lacking an independently verified fixture, PostgreSQL 17.6 and required isolation remains blocked; never run against production. #185 still requires current deployed schema metadata confirmation and synthetic authenticated database validation, with its own final approval before merge.
- Phase 4 approval satisfies the catalog/similarity preparation dependency; continue QA-09 and the shared QA-02/QA-10 design only within their remaining roadmap gates. Gym Visual matching and procurement remain deferred pending finalized requirements, comprehensive audit and approved catalog release 3.

- #182 `6ddf7bd` updates the roadmap with #183's next milestone; the consolidated Cloud handoff is `docs/cloud-database-validation-handoff.md`. At `3b31821` a clean no-secret `npm run verify` passed 3,793 tests, 14 skipped, nutrition 293/293, strict food 120 pass/5 skip, exercise 241/241; `6ddf7bd` changes roadmap/status prose only. The approved workout and p5_4 fingerprint remain unchanged.
- Draft #183 `8151e96` adds `docs/catalog-qa09-first-pass.md` from the approved candidate fixture, including a potential shared-classifier kettlebell-swing versus controlled-hinge mismatch. Independent review reproduced all nine documented classifier examples and found no blocking scope issue; GitHub `verify` passed. No evidence establishes that the approved workouts use the questionable pair. This is not a complete catalog audit, full-row review, release-3 migration or model implementation; the remaining roadmap gates and Gym Visual deferral apply.

## Permanent private fixture infrastructure — review in progress

- Fixtures repository #1 `d066c09`: independent review recomputed fixture hashes, 177 IDs/20 columns, six chunk digests and customer-data pattern scans. No blocker to treating it as a reference fixture was identified; source provenance and actual PostgreSQL 17.6 restore remain unverified. Updated manifest corrects stronger unsupported consistency and restore claims. No merge approved; the owner requires separate sequential approval of #1 then #2 after reviews.
- #186 `bc59141` adds JSONL and trigger-function fingerprints, PostgreSQL 17 `MAINTAIN`, and authenticated update/delete RLS assertions; independent static review found no new SQL blocker, but execution on PostgreSQL is outstanding. This head is allowlisted in proposed fixture workflow #2 `e224985`, which corrects prior fixture exposure to pre-isolation untrusted code and ordinary-log leakage. Fresh security review of that exact workflow is in progress; no workflow dispatched and no spending authorized beyond included free standard-runner usage.
- #187 `d3ca3e3` corrects failed serving-edit reads to stop before writes, passing local verify 3,844 tests/14 skips. Independent review identified a remaining stale-form/concurrent-update risk and rounding loss; investigate safe handling before final review. Fresh-source missing fiber/sugar can still become zero through frozen shared contracts; do not silently change those contracts, and document the separate unresolved nutrition-integrity decision. Do not merge #159 separately; the final reviewed serving fix must be included in #185.
- Read-only metadata showed client roles hold `TRUNCATE`, which bypasses RLS if a direct SQL path is available. Exposure is not established and no production permissions were changed; assess separately under its roadmap gate.

## Continued fixture and nutrition security review

- Independent re-review found fixture #1 `d066c09` suitable for approval as a reference fixture, subject to manifest limitations: 177-row and artifact/chunk hashes match and scans found no obvious sensitive data, but source provenance and actual PostgreSQL 17.6 restore were not independently confirmed. Do not merge before explicit owner approval; #2 is reviewed separately and requires a later, separate merge approval.
- Fixture workflow #2 `71b8cd2` corrected pre-isolation fixture exposure, mandatory PostgreSQL source checksum and obvious log-injection issues. Fresh independent review still found that always-uploaded partial evidence lacks completion/provenance and that UID-based network blocking does not prove Unix-socket broker egress is impossible; corrections are in progress. No workflow has been run. The current allowlist excludes #187 until its final commit is reviewed.
- #187 `d86acf7` has improved failed-read handling and an actionable invalid-servings error; full verify passed 3,845/14 skipped. Independent review found a pre-existing concurrent edit race and a new risk of combining stale form macros with newer supplemental totals. A safe atomic approach requires a separate database/security design or a product-visible change to reusable-food edit semantics; the owner has been asked which design to pursue. Missing fiber/sugar may also be coerced to zero through frozen shared contracts; do not silently change them or claim this is solved. Keep #185/#187 draft and do not merge #159 separately.

- #183 `be58b4e` now uses the approved private full-row catalog reference for aggregate-only analysis; all 177 identities and projected fields matched, and independent review reproduced findings. Its helper reports generic failures so malformed private input and paths are not printed; targeted regression and full verify passed. Manual coaching review and the unified QA-02/QA-10 model remain open.
- Fixture workflow #2 `c67c28d` now exports only complete, success-only aggregate evidence with bounded provenance, but deliberately **fails closed before fixture checkout** until isolation from local Unix-socket brokers is proven. A proposed no-network Docker container with immutable image, read-only input mounts, private writable tmpfs, no host sockets, capabilities or writable host paths needs independent review and a synthetic fixture-free rehearsal; no workflow run has been authorized or performed. #2's PR body was corrected to reflect this blocker. #1's current independent reference-fixture review is clean within documented limitations, but the user requested presenting both for sequential merge approval only after both pass review.

- Fixture workflow #2 `40936da` moves the unconditional blocker before checkout, installs and build to avoid wasting included runner minutes. Independent review confirms it is not execution-ready; the threat model still needs an implemented and tested container/seccomp boundary and a separately reviewed synthetic-only Linux rehearsal. No workflow dispatched. The test must distinguish an unsupported host VSOCK listener from actual seccomp-enforced denial. No Docker/Podman or PostgreSQL is available in the current local workspace.
- #183 `be58b4e` adds a fixed generic error and regression test to avoid echoing malformed private input or paths; independent review passed, including a valid-fixture aggregate rerun. Comprehensive trainer review remains open.
- For #187 stale edits, a no-DDL option can conditionally update the original log snapshot and preserve `food_id` without mutating reusable defaults, but changes saved-food behavior. The stronger parity-preserving option is a server-versioned atomic transaction/RPC with ownership checks, requiring a separately reviewed and approved schema/security change. A simple preflight read or client `updated_at` cannot establish atomicity. The owner was asked to choose; do not assume approval or perform schema changes.

- Combined draft #185 now includes the three independently reviewed #187 serving-edit commits at `a20d572`; no PR was merged. Fresh independent review confirmed identical changed-file contents and 41 focused tests passed. Independent full `npm run verify`: 3,845 pass, 14 skip; nutrition 293/293, strict food 120 pass/5 skip, exercise 241/241. The stale-edit race and frozen unknown-fiber/sugar-to-zero behavior remain explicit unresolved gates; the PR description states them. #159 is not to be merged separately.
- Fixture workflow #2 `ef10220` allowlists the combined `a20d572` candidate and #186 `bc59141`; its unconditional early no-fixture gate remains. Independently reviewed design requires implementation, secure namespace/runtime validation and a synthetic fixture-free rehearsal before review/merge, with no paid usage. No workflow was dispatched. The current fixture #1 `d066c09` remains reviewed as a reference only; the owner requested #1 and #2 be brought for sequential approvals after both pass review.
- #182 `da8eb09` records the private fixture, next cloud-isolation steps, catalog review and nutrition gates in the roadmap and consolidated status. #185 `a20d572` also passed GitHub `verify`; #183 `be58b4e` passed GitHub `verify`. The owner has not yet selected the nutrition stale-edit architecture. Preserve all approval and budget gates.

## Fixture approval, synthetic rehearsal and nutrition design

- At the owner's direction, fixtures #1 `d066c09` was independently reviewed, its PR description corrected and it was marked ready for a **separate merge decision**, which was requested and is not yet granted. Provenance is self-reported and PostgreSQL 17.6 restore remains unverified. Do not merge without explicit approval.
- Private synthetic rehearsal #3 `59ca0be` passed on a standard Ubuntu runner (Actions run 48061349780; 26 seconds). No real fixture, secret or repository checkout was supplied. Node 24.11.1 and PostgreSQL 17.6 ran; tests included a host pathname-socket connection attempt, a narrow AF_VSOCK denial and an RLS smoke test; a runtime-generated canary was absent from Actions logs. This is not proof of complete broker/seccomp isolation, full app compatibility or the real fixture. #2 `ef10220` remains behind its unconditional early gate and needs implementation and fresh independent review; separate merge and execution approvals remain required.
- Draft #189 `ad14ab9` contains an independently reviewed **design only** for server-versioned atomic serving edits and a separately versioned nullable nutrient representation. Actual ACL/RLS enforcement, shared-food concurrency, old-client and quarantine policy, v2 compatibility and production migrations remain decisions or later gates. No schema, data or frozen contract changed.
- Draft #183 `6340d42` independently reproduced the 15,576-pair class/basis screen and directional Swap-gate findings against the private reference; qualified coaching review of every exercise and the shared model remain incomplete. #182 `7b2081c` records these milestone changes in the roadmap.

### Subsequent review checkpoint

- #183 `967c870` records a first-pass coaching ledger for all 177 distinct exercises: 36 flagged for follow-up and 141 with no prioritized finding in that pass. Independent sampling found no confirmed blocker; this is not a qualified trainer certification or independent verification of every entry. GitHub `verify` passed on that exact head. Release 3 and Gym Visual procurement remain gated.
- Fixtures #2 `083213b` adds an unwired, guarded container implementation. Independent review found that staged Git checks do not authenticate repository contents against replacement objects or hostile configuration, and that repeated allowed evidence lines leave an unbounded output channel. Correct both and independently review and rehearse the exact resulting implementation with synthetic data before considering removal of the unconditional gate. No real-fixture validation, merge, or execution is authorized by this checkpoint.
- Fixtures #1 `d066c09` remains ready and mergeable, with its independent merge decision pending. The fixture's self-reported MM1 provenance and PostgreSQL 17.6 reconstruction remain unverified; approval of #1 does not approve #2 or a validation run.

### Synthetic runner and nutrition draft checkpoint

- Fixtures #2 `d4eff36` remains inert behind the unconditional gate. A fresh independent static review found no new confirmed blocker but could not certify the actual runtime, automatic mounts or all broker paths. Synthetic #3 `e931232` passed Actions run 48063633111 on a standard runner: exact filter probes, fake-input rejection by the draft host, and sanitizer negative tests; the canary did not appear in ordinary logs. This is not a positive end-to-end runner test, real-fixture validation or authorization to remove the gate. Trusted host/root/daemon assumptions and complete mount inventory remain review items.
- Owner approved nutrition draft implementation and isolated tests only, separately from Adaptive Programs. Draft #190 `cfb0617` characterizes existing v1 unknown-to-zero behavior; #191 `b6e8724` adds inactive shared null-aware scaling with v1 unchanged. Both received independent reviews with no material findings and full verify passed locally. Neither establishes end-to-end unknown preservation or atomic persistence. Old clients' unguarded direct writes and shared-food concurrency require an explicit enforceable rollout boundary; migration/rollback planning, authorization and disposable database tests remain open. No production migration, merge, deployment or activation is authorized.
- #182 `c934efc` records the nutrition draft authorization and its continuing production gates in the roadmap. Fixtures #1 `d066c09` is still awaiting its separate merge decision.
- **Critical runner finding:** guarded fixtures #2 `95d3df7` and its synthetic variant wrapped a command block in a Bash `||` context, suppressing `errexit` inside the block. Reaching later stages in synthetic runs does not prove earlier checks passed. Correct fail-stop behavior in both scripts, add an intentional intermediate-failure regression, independently review, and repeat the full synthetic rehearsal. The real-fixture gate remains closed. No production or fixture validation has been performed.

## Claude takeover checkpoint — 2026-12-09 (Codex at usage limit until 2026-12-10 04:07 ET)

All listed heads were refreshed from GitHub and matched the stated checkpoints (MM #179 `31d0fa6`,
#182 `c934efc`, #183 `967c870`, #185 `a20d572`, #186 `bc59141`, #189 `ad14ab9`, #190 `cfb0617`,
#191 `b6e8724`; fixtures #1 `d066c09`, #2 `e3a20f4`). No MM PR newer than #191 exists. Fixtures
**#3** (`ci/synthetic-isolation`, the synthetic rehearsal) was not in the handed-over list; its last
five full-orchestration runs (`50003b6`…`45bcd05`) had all **failed**.

- **Runner fail-stop blocker resolved.** The synthetic workload still wrapped its block in
  `{ ... } || { ... }` and also used `! grep`, an `&&` list, an SIGPIPE-prone `env | grep` and the old
  fail-open mount check. Both synthetic scripts are regenerated from the reviewed real runner; they
  now differ only by synthetic pins and fixed stage markers. New `validation/test-errexit-guard.py`
  injects six intermediate-failure kinds into each real guarded block and proves it detects the old form.
- **Independent review of fixtures #2 `e3a20f4`** (by Claude, not its author): the `docker inspect`
  gate was a bare `assert`, accepting a privileged host-network container under inherited
  `PYTHONOPTIMIZE` (reproduced) — fixed with an explicit exit and `python3 -I`; in-container
  `CapEff`/`NoNewPrivs` and `PG*` removal checks added (`5507838`). The rehearsal confirmed the
  pinned PostgreSQL image has **no git**, so the real runner could never pass; a pinned read-only
  `git-head-shim.sh` now answers only the two exact `rev-parse` calls (`5e793c1`). Findings are in
  `validation/container-isolation-design.md`.
- **Synthetic rehearsal PASSED**: Actions run 48410765785, fixtures #3 `82a79aa`, ~80 s, standard
  runner: regressions 262 + 9, fake-fixture rejection, broker/loopback denial, capabilities, canary,
  PostgreSQL 17.6 RLS smoke and full synthetic orchestration to a complete sanitized summary. The
  first fail-stop run exposed the real orchestration fault (stage extracted under `umask 077`, so
  user 999 could not read the app); now read-only accessible. Not real-catalog fidelity, exhaustive
  isolation or production readiness. `synthetic-git.sh` is superseded and unused (removal needs approval).
- **Fixtures #1 `d066c09`**: open, ready, mergeable `clean`; manifest/schema/rows hashes equal the
  pins in #2; 177 rows. Awaiting Effi's **separate** merge decision. Provenance and an actual 17.6
  restore of the real fixture remain unverified until #2 runs.

**Next (in order):** (1) Codex independently reviews Claude-authored fixtures #2 `5507838` + `5e793c1`
and #3 `637ac51`…`82a79aa`; (2) Effi decides #1, then #2, separately; (3) only after both merges and
explicit execution approval, remove the unconditional gate in a reviewed change and run the real
PostgreSQL 17.6 validation of #186 `bc59141` + #185 `a20d57` — note #2 must be staged readable by
user 999 too (same `umask` lesson); (4) Phase 5 storage approval → Phase 6 integration; (5) nutrition
draft (#189–#191) and catalog audit (#183) continue as separate workstreams. Gym Visual procurement
remains the 5.1.6-L milestone after final exercise requirements. Nothing merged, migrated, deployed,
published, activated, permission-changed or paid for.

### Fixtures #1 merged (owner-approved 2026-12-09)

- Effi approved merging fixtures #1 at exact head `d066c0974e59166301bcd73e5d1e4e4b4b4f42c8`. Merged
  via the GitHub API with that SHA as a head guard: merge commit
  **`c029b17530c20f0a255b56699ed65c6ef9908b68`** on `main` (parents `d217395`, `d066c09`). Its tree is
  byte-identical to `d066c09`. Verified on merged `main`: `manifest.json` `cd6330f7…0a08`,
  `exercises-schema.sql` `f9b4f1bf…2b5e`, `exercises-rows.jsonl` `ec4bdf25…310e` (177 rows) — each
  equals both the manifest's recorded artifact hash and fixtures #2's pins.
- Synthetic rehearsal evidence for run 48410765785 is preserved in fixtures #3 `0b8352d`
  (`validation/rehearsal-evidence/`: run metadata, pinned inputs, verbatim result lines, full
  synthetic-only job log, SHA-256 `514c296b…5f36`). The log's only credential-like lines are
  Actions-masked checkout headers (`basic ***`); the runtime canary occurs 0 times.
- Fixtures #2 (`5e793c1`) and #3 (`0b8352d`) remain open drafts behind independent review of the
  Claude-authored commits and their own separate approvals. No real-fixture workflow has run; no
  other merge, migration, deployment, activation or spending occurred.

### Nutrition draft slice (authorized draft/isolated testing only)

- Draft **#192** (`a885043`, stacked on #189) implements only the #189 *Schema* paragraph: pending,
  **not applied** `food_logs.edit_revision` (1 on insert, +1 on every update, client values ignored)
  with rollback and `benchmarks/nutrition-edit-revision/run.sh` (reuses the #186 harness). Local
  PostgreSQL **16.15**: T1–T7, R1, C1–C2 pass; #186 suite 15/16, the single expected difference being
  its "no user triggers on nutrition tables" baseline assertion (T7 covers its provenance checks).
  17.6 not yet run. The RPC, enforcement boundary for legacy direct writes, shared-`foods` conflict
  policy, quarantine location and v2 null semantics remain owner decisions; nothing chosen here.
- Exercise catalog (#183) untouched this session — Codex's workstream; remaining item is qualified
  coaching review of the 36 flagged exercises and the QA-02/QA-10 shared model.

### Nutrition write boundary (owner directions approved 2026-12-09)

Effi approved five directions for draft implementation and isolated testing (trusted server
boundary with forced refresh for legacy clients; version-aware reusable foods, first commit wins;
server-side shared versioned quarantine; v2 nullable fiber/sugar; full rollback on reusable-food
failure). Recorded in #192 `docs/nutrition-write-boundary-design.md`.

- **#193** (draft, stacked on #186, `33c670e`): harness T14 now checks the exact expected set of user
  triggers (`MM_EXPECTED_USER_TRIGGERS`, default none). #186 `bc59141` — pinned by fixtures #2 — is
  unchanged. Baseline 16/16; migrated + expectation 16/16; migrated without it 15/16 (negative control).
- **#192** (`b537957`): slices 1–2 pending, not applied — `food_logs`/`foods` revisions and
  service-role-only `nutrition_apply_log_edit_v1`. PostgreSQL 16.15: 19 SQL + 4 concurrency checks and
  nutrition suite 16/16 pass. Open for owner review: the boundary no longer overwrites a same-named
  USDA definition's defaults (today's behaviour does).
- Independent review of #192 slices 1–2 launched (separate reviewer agent); findings to be recorded
  here. **Next slices:** `/api/nutrition-write` + `NQ_RULES_VERSION` + flagged client edit path;
  source replacement and inserts; v2 adapters and incomplete-data display; R3 enforcement trigger.

### Nutrition boundary — review and slice 3 (2026-12-09, later)

- Owner approved protecting provider definitions from personal log edits; personal versions are
  separate manual foods; surfaces must distinguish provider from personal values
  (`food_logs.values_modified`, NULL = unknown history).
- Independent review of slices 1–2 (`b537957`): **no blockers**; all findings addressed (bounds,
  bigint-safe revision, supplemental totals on servings change, rollback-order guard, INVOKER).
- #192 now at `c7fb42e`: slice 3 = shared `nutrition-write-core.js`, `nuRescaleServingTotals` moved
  verbatim into `food-core.js`, `NQ_RULES_VERSION`, flag-gated `api/nutrition-write.js` and client
  edit path (both off). Evidence: PG 16.15 22 SQL + 4 concurrency + 4 end-to-end checks, suite 16/16;
  node 120/121 files (ai-food-parse needs a dependency not installable here), eval exit 0, food 100%,
  exercise 241/241. Open owner items: input bounds, "save as your own food" UI, migration/flag/
  permission approvals. Next: slice 4 (source replacement + inserts), 5 (v2 nutrients + labels),
  6 (R3 enforcement).

### Nutrition write-boundary release package (2026-12-09, evening)

Owner approved technical ceilings (as safety limits, separate from nutritional validity), the
"Save as my own food" flow, and the remaining draft implementation. #192 head `f272e66` (all
inactive: 6 pending migrations with rollbacks; flags off):
- "Save as my own food" inline panel (no dialogs; duplicate-safe; version-aware).
- Inserts (idempotent on client id) and source replacement through the boundary; quarantine and
  `_panel.js` plausibility re-applied at write time; validators/helpers shared by edit and insert.
- v2 nullable fiber/sugar: additive `nutrientsV2` at USDA/OFF adapters, #191 `b6e8724`
  cherry-picked, `nuSupplementalV2`/`nuSumSupplementalV2`/`nuFormatSupplementalV2`, food-card
  indicator (flag).
- Provider vs personal: `nuPersonalVersion` for recents/saved meals/favorites (closes a gap where an
  edited USDA entry merged with and reopened as the provider food); "Your version"/"Your values" labels.
- R2 monitor + R3 enforcement (+ TRUNCATE/TRIGGER revoke) pending with exact-restore rollbacks;
  `nutrition-boundary-inventory.test.js` gates R3.
- Evidence: PG 16.15 35 SQL + 4 concurrency + 7 end-to-end, suite 16/16; node 123/124 files
  (ai-food-parse dependency), eval exit 0, food 100%, exercise 241/241. Independent review of the
  final SQL head launched against frozen `a0da384` files.

## Checkpoint 2026-12-09 — nutrition write boundary: final review closed (MM #192 @ `7d232ba`)

- Nutrition feature scope is **frozen**. No new features.
- Independent review of SQL head `a0da384`: 1 blocker (R2 monitor never counted — DEFINER `current_user`), 3 important (refresh rename collision, v1-rollback-under-R3, personal values under a provider source), 4 minor. All fixed with tests; table in `docs/nutrition-write-boundary-release.md` §7.
- Re-verified (PG16.15, non-root runner): `benchmarks/nutrition-edit-revision/run.sh --pg16` → 37 PASS + C0–C5 + I1–I7; Node 123/124 (ai-food-parse: SDK not installable in this sandbox); eval 0; food strict 100%; exercise strict 241/241.
- Release package: `docs/nutrition-write-boundary-release.md` (authenticity options §1, representation §2, UX §3, compatibility §4, 10-stage release §5, blockers vs optional §6, review §7).
- **For Codex:** independent review of #192 at `7d232ba`, then the PG17.6 run of the same harness. Nothing is merged, migrated, deployed or activated. Migrations stay in `supabase/pending/`; `NUTRITION_WRITE_BOUNDARY` and `window.NU_WRITE_BOUNDARY` stay off.

## Checkpoint 2026-12-09 (late) — second nutrition review closed; separate PG 17.6 workflow drafted

- **ChatGPT static review of #192 @ `7d232ba`:** 6 findings, all confirmed with code evidence and closed at `65e329a` (docs `705d155`). Detail: `docs/nutrition-write-boundary-release.md` §7b.
  1. R2 monitor swallowed errors → failures recorded by error code + WARNING, `nutrition_legacy_monitor_health` view, R3 gate now needs health + zero failures + opening/closing canaries. New test M2 injects a fault; it caught a real bug (column `sqlstate` vs PL/pgSQL `SQLSTATE`, 42702) — fixed.
  2. Inventory test widened: recursive scan of all shipped code, SQL function writers (a DEFINER writer would pass R3's `current_user` check), RPCs, dynamic paths, SW replay; 13 negative controls.
  3. Unknown serving weight: weight-free panel checks now always run; `grams` NULL = weight-free checks only.
  4. Client-asserted provider values: binding consumer rule in release doc §1, `docs/architecture.md`, and a 4.4 dependency note in `docs/ROADMAP.md` §10.5.
  5. Release doc gates on exactly 38 SQL + 6 concurrency + 7 end-to-end.
  6. CI: required workflow run manually (run 48461994148) on `65e329a` (contains current main) — green incl. ai-food-parse. Re-run on the finally approved head.
- **Fixtures #4 (draft, `ci/validate-nutrition-boundary`):** separate PG 17.6 workflow for the nutrition boundary only — no fixture checkout, no secrets, allowlisted #193 `33c670e` + #192 `705d155`, exact count gate. Kept apart from #2's Adaptive Programs pin. Needs review + approval to merge and to run.
- **Fixtures #2/#3:** independent security review in progress (frozen heads `5e793c1`, `0b8352d`). #2 still contains its hard "blocked until broker isolation verified" step; Phase 5 validation stays gated on this chain.
- **For Codex:** review #192 @ `705d155` and fixtures #4. Nothing merged, migrated, deployed or activated.

## Checkpoint 2026-12-09 (night) — fixtures security review

- Independent security review of fixtures #2 (`5e793c1`) and #3 (`0b8352d`): container machinery sound (seccomp filter, inspect gate, sanitizer allowlist, hash pins all verified locally); #2 "not ready" (container runner never wired into its workflow; legacy iptables path behind the gate), #3 "ready after fixes".
- **#3 → `b6c3b4a`:** F4 fixture-absence check via local object store (main with fixture merged in), F5 `validation/**` trigger, F10 `-I` everywhere + explicit inspect gate, F12 comment. Rehearsal run 48463046290 **success**.
- **#2 → `2fd9e63`:** container-host.sh is the only path, legacy path deleted; reviewed staging from pinned fixture commit `c029b17` (3 hash-checked files); main-only dispatch behind `fixture-validation` environment; gate kept. Open: owner must create/protect the environment before lifting the gate; integrated synthetic rehearsal with the design's negative cases (F6); minor F7/F8/F9 in shared scripts (keep #2/#3 byte-identical; #3 pins container-host.sh hash).
- Follow-up independent review requested for #4 and the #2 rewrite.
- Catalog audit step 1 (read-only production fingerprint of `public.exercises`) was refused by the session's permission check; awaiting owner approval.

## Checkpoint 2026-12-09 (night 2) — follow-up review of fixtures #4 and the #2 rewrite

- **#192 → `f726411`:** the follow-up review found the nutrition runner could never pass on Node 24 (spec output vs a TAP-only grep) and that `|| true` hid the suite's status, so a failing suite could pass once that was fixed. `run.sh` now requires the suite's recorded `exit=0` and exactly 16/16/0 in either format, counts SQL checks only from server `NOTICE:  PASS` lines, and requires C0 to fail for the expected reason. Verified on PG16: TAP and spec pass; a planted 15/16 failure fails the run in both. CI run 48464007143 on `f726411`: success. (The #193 harness `run-isolated.sh` exits 1 under TAP because its summary grep expects spec output; harmless now, worth fixing in #193.)
- **Fixtures #4 → `c32d909`:** allowlists `f726411`, pins Node 24.11.1, gates on the suite verdict.
- **Fixtures #2 @ `2fd9e63`:** reviewer: findings 1, 2, 11 resolved, 3 mostly; ready for owner approval to merge **with the gate in place**, not to lift it. Open: N1 (any write-access user or workflow token can read the fixture; environment protection is a real boundary only if the fixture sits behind an environment-scoped secret — owner decision), N2 (summary lacks provenance lines), N3 (design doc should list findings 7–9 as open), F6 integrated rehearsal with negative cases.

## Checkpoint 2026-12-10 — owner decisions executed; #2/#3 ready for exact-head merge approval

- **Production catalog fingerprint (owner-approved, read-only, aggregates only):** MM1 `public.exercises` at 2026-12-10 03:44 UTC equals the reference fixture: 177 rows, ids `5b195d9c…`, rows `974c6fb2…`, jsonl `c48ee5c1…`, columns/constraints/indexes identical, last change 2026-12-05 (release 2).
- **Trust boundary:** trusted-writer model accepted for the exercise-only private fixtures repo; documented in `validation/container-isolation-design.md`. Environment required reviewers are unavailable for private repos on Free/Pro/Team (GitHub docs), no upgrade authorized → `environment:` replaced by main-only + owner actor/triggering-actor conditions (procedural).
- **Fixtures #2 `4327f8c3b0d6440c33b4ebd76a737d3c35709c2a`:** shared `stage-inputs.sh`, equality `inspect-gate.py` (+34 offline negative controls), workload capability/isolation probes, single-line metrics, bounded timeout, provenance summary. Stop step intact. Third independent review: **ready for exact-head merge approval with the gate intact**. Before lifting the gate: R1 extend inspect gate (Entrypoint/Cmd/Image/GroupAdd/AppArmorProfile/tmpfs options/Masked+ReadonlyPaths), R2 `/dev/shm` find outside `$()`, R3 require EPERM/ECONNREFUSED codes in probes, R4 `ro` flag on injected /etc mounts, R5 timeout exit 124; then fresh review + owner approval.
- **Fixtures #3 `49166c3a98ff97b87a8bcc5ceec6fcb530beb21d`:** integrated rehearsal (shared staging → host generated by `make-synthetic-variant.py`, `--check` in CI) with negatives (bad checksum, planted socket, live abstract listener, timeout cleanup, missing image). Run 48467620643 success; evidence committed (log SHA recorded, canary 0). Review: **ready for exact-head merge approval**. Shared files byte-identical with #2; #2-then-#3 merge conflict-free. Both PRs are still drafts (must be marked ready to merge).
- **Fixtures #4 `c32d909`:** pending independent review; not merged or dispatched (owner).
- **Nutrition docs reconciled** on #192 (`2979274`; code under test `f726411`): single "current verification state" table — 38 SQL + 6 concurrency + 7 end-to-end + suite 16/16/0, CI 48464007143, fixtures #4.
- **Catalog audit (#183 `20720f8`):** production fingerprint recorded (step 1 done); `benchmarks/catalog-pair-worksheet.js` lists every pair Swap shows (829 across 177; 653 Best); `docs/catalog-replacement-pair-review.md` gives trainer-level recommendations (demote to Related: core flexion vs hip-flexion, rotation, plank/side plank, seated vs straight-knee calf, single-leg RDL → floor pulls, good morning → floor pulls, lateral vs sagittal lunges, mobility pairs; notes: impact, swing intent, walkout, band squat) and 16 no-suggestion exercises (6 intended, 10 catalog gaps). Owner/trainer sign-off pending; no Swap code changed.
- **Roadmap:** §10.13 status note added on this branch.

## Checkpoint 2026-12-10 (b) — fixtures merged; hardening done; Swap decisions shipped as PR

- Fixtures #2 → main `074408a`, #3 → main `0c11e7d` (owner-approved exact heads). Verified: stop step first, reviewed files byte-identical, fixture/evidence hashes intact, offline suites pass on main.
- Fixtures #5 `cebc4ab` (R1–R6 hardening, one batch): rehearsal 48469747042 success; consolidated review: ready to merge; **no genuine blocker to lifting the stop step for one real-fixture run once #5 is merged.** Fixtures #6 (draft, stacked on #5): removes only the stop step — owner approval required.
- MM #194 (`feat/swap-coaching-directions`): owner's four Swap decisions in the shared rule (`ACTION_BY_NAME` caps to related; same-family emphasis-first ordering). 34/177 lists change; approved workouts and p5 payload unchanged. Needs independent review before Phase 6 (§10.16c).
- Catalog remaining decisions grouped A–G in `docs/catalog-replacement-pair-review.md` (#183 `3712f0a`).
- Owner efficiency direction: no new infrastructure or redesign; one consolidated review per batch; concise checkpoints.

## Checkpoint 2026-12-10 (c) — approved merges and both PG 17.6 validations done

- **Merged at exact heads (owner-approved):** fixtures #6 `17e9e48` → main `34ec921` (only the stop step removed; main-only, owner-actor and SHA allowlist intact); fixtures #4 `c32d909` → `d72406b`; MM #194 `a1c13bb` → main `ee322a7` (verify green, 0 behind main).
- **Real-catalog PG 17.6 (run 48472983963, harness `bc59141`, nutrition `a20d572`): PASSED.** The workload exits nonzero unless every `fail`=0 and every `tests`/`pass`>0 (phase5, nutrition_normal, nutrition_hard) with `complete=true`. Exact counts are in artifact `db-validation-evidence` (16366107470); this session's network blocks the artifact host, so Effi can download it from the run page.
- **Nutrition boundary PG 17.6 (run 48473083324, harness `33c670e`, package `f726411`): PASSED** — 38 SQL + 6 concurrency + 7 end-to-end, suite 16/16/0, no FAIL lines.
- **#194 deploy:** production `dpl_5zfTHyHoTi48ig29J7N5jYTUvPNb` READY at `ee322a7`, aliased to musclemotivation.fit; served `exercise-substitution.js` carries the emphasis-first ordering and group-F notes; 166/166 Swap tests pass at `ee322a7`; no runtime errors in the first hour.
- Docs: roadmap §10.13 status and Phase 5 approval §4 (PG 16-vs-17 risk closed) updated.
- **Next:** Effi decides p5_1 → p5_2 individually (stage preconditions §0a re-checked read-only immediately before each; p5_3 still needs its separate security review; p5_4 held). Nutrition release stage 2+ per `docs/nutrition-write-boundary-release.md` §5 needs separate approval (#192/#193 unmerged). Catalog group G waits for release 3. Nothing migrated, activated or permission-changed.

## Checkpoint 2026-12-10 (d) — protocol, Phase 6 slice, approval packages (Claude)

- **Draft PR #195** (`docs/checkpoint-protocol`): AGENTS.md §8.3 incremental checkpoint protocol (CLAUDE.md imports it). Owner merges.
- **Draft PR #196** (`feat/adaptive-p6-equipment-gate`, Claude owns): Phase 6 step 1. `ProgramVariants.equipmentCandidateFilter(setup, inventory)` is the one equipment gate for Swap and the picker (`runDiscovery({ candidateFilter })`). Not wired to any page. Tests 3778 pass / 4 `ai-food-parse` (SDK not installed locally); eval 0; food 100%; exercise 241/241. **Next on #196:** wire both gates behind the adaptive flag once p5_2 (`profiles.equipment`) exists; Profile equipment checklist; Train variant load.
- **p5_1 package:** files unchanged on main (sha256 `7d4feb78…` / recovery `ef2b8628…`). The PG 16-vs-17 risk is closed by run 48472983963. Awaiting the owner's yes or no.
- **Nutrition release package (#192 `f726411` code, #193 `33c670e`):** stage 1 is done (PG 17.6 passed, run 48473083324). Blockers left before stage 2 (merging #189→#192 stack + #193, flags off): (1) Codex review of the complete package — no review is recorded on #189/#192/#193; (2) CI `verify` re-run on the exact head to merge; (3) the stack's PRs target draft branches, so the merge order needs an owner decision. Stages 3–9 each need separate approval (two migrations, then an env var for the test account, real-device test, rollout, the R2 monitor, and the R3 permission change).
- **Release 3 catalog additions (for owner review, nothing approved):** suitcase carry; band/cable hip adduction; no-jump step-up (for Box Jump); bent-knee home calf raise; band face pull; band glute kickback + bodyweight donkey kick; side-lying hip abduction; floor dumbbell fly; bodyweight good morning + bodyweight single-leg RDL; Front Raise / Upright Row variations (QA-10). Sources: #183 `docs/catalog-replacement-pair-review.md` group G, `docs/program-exercise-requirements-survey.md` §3a. Groups A–F already shipped in #194.

## Checkpoint 2026-12-10 (e) — Codex independent review

- Recovered #179 at `cffbf877`; Codex is writing this handoff after Claude completed its assignment. The feature branches are review inputs. Both reported PostgreSQL 17.6 results and live #194 carry forward.
- Reviewed #195 at `11274e4`. The shared AGENTS.md rule and existing CLAUDE.md import support one handoff, incremental remote commits and one writer per branch. Ready for owner approval to merge that head. Agent workflow only, with no customer behavior change. The operational risk is overlapping writers, handled by the ownership rule.
- Next: review the Phase 5 SQL and approval package, then #196, nutrition and the trainer decisions. Production approvals remain separate.

### Phase 5 storage and separate p5_3 security review

- All eight migration/recovery SHA-256 values match fixtures `34ec921` and the #182 pins. The p5_1–p5_3 pairs are byte-identical on main `ee322a7`; the p5_4 pair at #182 `c934efc` was exercised by `bc59141` in successful PG 17.6 run 48472983963. No repeat run needed.
- **p5_1 ready for separate production approval** (apply `7d4feb78…` via tracked migration). Adds an initially empty, authenticated SELECT-only RLS table and private boolean helper. No customer change. Before apply confirm §0a, effective grants (including inherited/PUBLIC privileges), free object names and API schema exclusion. Post-check zero rows, FKs/check/unique/index/trigger, ACL, RLS and exact helper body, owner and fixed search path. Recovery `ef2b8628…` requires separate approval, an empty table and prior removal of the p5_3 dependency. Serialize recovery with privileged writers.
- **p5_2 ready for separate production approval after verified p5_1** (apply `99a31f29…`). Adds nullable `profiles.equipment text[]` with no default; NULL preserves legacy setup and an empty array records a deliberate no-equipment choice. No customer change. Recheck profile own-row policies/effective grants and zero populated values after apply. The catalog-only change still needs a table lock. Recovery `e7c6b0e3…` must check with profile writes blocked or under a table lock acquired before the check, because the pinned script checks before acquiring the DROP lock. Otherwise a newly saved answer could be lost. Recovery needs its own approval.
- **p5_3 SQL security review passes subject to preflight.** The old own/entitled read paths remain, and the new published-platform route repeats the exact entitlement join and is also constrained by variants RLS. The qualified, fixed-path definer avoids recursion and returns a boolean. No new write policy or client write grant. Before approving apply `a7489f1f…`, confirm p5_2's version, the empty p5_1 table and its effective ACLs, the helper's exact body/search path and trusted owner with RLS bypass, trusted schema CREATE grants, and that `mm_private` is excluded from PostgREST exposed schemas. These production-side conditions were not rechecked. Stage checks are broader than the SQL's self-checks. No customer change while empty; future publication makes entitled variant reads possible. Exact-text recovery `b0e1fdbb…` requires its own approval.
- **p5_4 programming and isolated validation gates are satisfied.** #182 approval at `7350b1b` covers the documented training trade-offs. PG 17.6 tested the generated `1b5bfc13…` and recovery `5e16c38b…`; older “regenerate/obtain fixture/validate” notes are stale. Still pending separate approval for that payload after p5_3 and current payload preconditions. It inserts 13 private home Routines and 13 mappings, preserving gym originals. No publication or activation. Recovery refuses published/used routines and requires serialized writes while it checks.
- Next: Phase 6 gate and caller plan.

### Phase 6 equipment gate

- #196 `b41acdf` is approval-ready as an unwired foundation. It delegates equipment eligibility to `allowedInSetup`, preserves discovery ordering and legacy behavior when omitted, and excludes customs with a constrained picker. Exact-head Continuous Evaluation run 48474629265 passed, covering the local SDK gap. Approval is to merge this exact unwired PR. Customers see no change. Main risk is treating the helper alone as complete enforcement.
- **Wiring/activation gates:** Pass the same effective session context to Swap, picker and the final Add/Swap action; retain the existing equipment-free rule and #194 ranking. Gate shortcuts (Favorites/Recent), fallback lists, custom creation and final selection, which lie outside `runDiscovery`. Resolve NULL via legacy `gym_access` and keep explicit empty inventory distinct; validate setup before the helper (gym intentionally accepts all canonical equipment and an unknown setup falls through). Preserve unmanaged/template sessions and flag-off behavior; preserve an in-progress session and history when settings change. Keep the automation ability checks separate from manual equipment eligibility.
- Before test-account use, prove Profile persistence after p5_2 and Train/Workout loading with correct entitlement, setup, frequency and length/payload contract from #182; a customer client cannot read p5_4 while private. An approved access/publication plan is required before testing real variant reads. #178's bands-only rule and matching instructions remain open; until they agree, keep Band Chest Press anchor-only. Render guidance for equipment-ineligible exact searches without calling the exercise missing from the catalog.
- Next: nutrition stack, then release 3 trainer decisions.

### Nutrition release review

- Reviewed #189 `ad14ab9` (design), #192 `2979274` (runtime/SQL from `f726411`, three documentation files changed after it), and #193 `33c670e` (exact trigger inventory), including #185 `a20d572` and the extracted #186 harness dependency. GitHub confirms fixtures run 48473083324 passed with the documented 38 SQL + 6 concurrency + 7 integration and 16/16/0. Carry it forward. The reviewed PG pass covers the SQL/core suite; it missed two browser state failures below.
- **Hold #192.** `nutrition.js:306–380` shares one pending insert ID across all food saves. When the first insert commits but its response is lost, a different entry in the same modal can reuse that ID (the same state is shared with batch callers). The SQL returns `already_saved` by user+ID alone and the browser reports success for the second entry even though only the first exists. A focused Node check confirmed wrong-entry success. Scope retry identity to one logical entry/payload and keep distinct IDs across modal/batch items; verify identical retry and changed-entry behavior and that batch retry does not duplicate completed items.
- **Hold #192.** At `nutrition.js:2527–2566`, an optional extras read error discards a known `values_modified` marker already available on the log. A focused Node check confirmed that an edited USDA row then snapshots with provider identity and the member's changed values. Carry the known marker through Saved Meals/Copy Yesterday on a failed extras read and test replay. Keep unknown history unknown and preserve known null versus zero.
- **Simplest merge path.** First review #185 as the sole active quarantine/panel/community and serving-edit release against current main (brownfield behavior changes even with boundary flags off). It already includes #159 and #187. Use its existing green isolated storage evidence; get final integration CI and exact-head owner approval. Then one main-targeted nutrition PR with #189's design (label as historical and link the implementation contract), fixed #192 and only the nutrition harness files needed from #186 through #193 (`extract-schema.js`, `metadata-fingerprint.sql`, `pg-shim.js`, `run-isolated.sh`, `run.js`, after checking transitive dependencies). No separate merge of #190/#191 or the Phase 4/5 ancestry of #186. The existing pinned external harness remains valid evidence. #189 and #193 changes are ready to include, under approval of that exact final PR, with documentation/test-only customer impact. The candidate is three main commits behind; get required `verify` on the final integrated head. Re-run targeted client tests for the fixes, and repeat PostgreSQL validation only if SQL, DB-facing contracts or harness behavior materially changes.
- **After merge, separate approvals.** Keep flags off. Approve tracked edit-revision and boundary migrations individually after PITR/schema checks. Approve deployment/config for a real test-account gate (server env opens the route to authenticated callers globally; a browser flag alone is not an account allowlist). Verify real PostgREST and iOS Safari, Android Chrome, installed PWA and save/replay/edit/conflict flows before owner approves customer rollout. Approve R2 aggregate monitoring separately; document the counted opening/closing canaries outside the zero-legacy result or subtract only their known increments. R3 requires a healthy zero-legacy window, a current inventory including deployed DB writers/effective grants, proof stale clients get actionable refresh guidance, and explicit enforcement/TRUNCATE/TRIGGER permission approval. Restore R3 before switching back to legacy writers; its recovery grants privileges unconditionally, so use it as written only if the recorded pre-R3 ACL matches the restore. No nutrition approval inferred from review or PG success.
- Optional: signed provider snapshots, totals UI and TAP-summary portability for the standalone harness. Current treatment is client-asserted provider values with per-user scope; no cross-member or Coach verification claim.
- Next: trainer release 3 package and final checkpoint verification.

### Release 3 trainer decisions

Review group G in #183 `3712f0a` against the 177-row reference and the current Program survey. Groups A–F are live through #194. Approve the following coaching choices for guarded draft preparation. The choices add library/picker options and honest Swap alternatives. A separate migration decision controls when customers see them, and existing Programs do not acquire new prescriptions from this approval.

| Candidate | Trainer decision and overlap |
|---|---|
| Suitcase Carry | Add the one-hand dumbbell carry. Farmer Carry already covers bilateral carry/grip; unilateral anti-lateral-flexion earns a separate identity. Cue level trunk and train both sides. Separate tracking and progression. |
| Standing Band Hip Adduction | Add one home version with a secure low anchor and suitable ankle attachment. It fills the Adductor Machine gap. Standing Band Hip Abduction is the opposite action. Defer a separate cable version pending a demonstrated need. |
| Bodyweight Step-Up | Add only as the controlled no-jump option with a stable low step. Different from loaded Dumbbell Step-Up and from Box Jump's power/landing intent. Related to Box Jump, no equipment-free tag. Resolve existing 'step up' alias ownership without moving stored IDs. |
| Standing Bent-Knee Calf Raise | Add a floor version with bent knees held and safe balance support. It fills the home knee-flexed calf gap while existing straight-knee calf raises keep their identity. Review usable range and loading progression before calling it a close substitute for loaded Seated Calf Raise. |
| Band Face Pull | Add, with a secure high anchor at an appropriate line of pull and a demonstrated finish. Keeps the cable Face Pull action. Rear Delt Fly and Band Pull-Apart remain related alternatives with different mechanics. |
| Band Glute Kickback and Bodyweight Donkey Kick | Add as distinct equipment/loading choices. Match the band version to Cable Kickback with a reviewed low-anchor/ankle setup. Donkey Kick offers equipment-free bent-knee hip extension, with lower loading and a stable pelvis. Glute Bridge is an existing different position; Triceps Kickback is unrelated. |
| Side-Lying Hip Abduction | Add as the equipment-free alternative to standing band/seated machine abduction. Cue stacked hips, controlled range and limited pelvic roll. |
| Floor Dumbbell Fly | Add a shortened-ROM fly for dumbbells without a bench. Distinguish Bench Dumbbell Fly, Cable Fly/Pec Deck and Dumbbell Floor Press. Cue controlled floor contact and conservative load; give it its own alias and demo. |
| Bodyweight Good Morning and Bodyweight Single-Leg RDL | Draft the bilateral Good Morning first as a low-load hinge drill. It overlaps the loaded Barbell Good Morning and is unsuitable as a strength/power replacement for heavy RDLs or swings. Defer the single-leg variant unless a planned session needs independent balance/progression; the existing Single-Leg RDL is loaded. |
| Front Raise and Upright Row | Defer extra rows until QA-10 identifies a useful equipment/progression gap, e.g. a band/cable front raise or an individually tolerable dumbbell/cable upright row. Current dumbbell Front Raise and barbell Upright Row have distinct intent; an empty Best list is acceptable. |
| Band Chest Press (existing identity) | Include the already requested anchored and band-behind-the-upper-back instructions in the draft. Verify safe anchor/door orientation and band placement/condition; align the #178 requirement with both instructions. Keep one exercise identity if both setups can be shown clearly and preserve the same movement intent. |

- **Release gate:** Effi/trainer decides the shortlist, equipment/ability conditions and which replacements are Related. Resolve aliases (Step-Up, Fly, Good Morning, Kickback), validate instructions, library coverage and shared eligibility, and map needs across every planned adaptive Program plus custom Routines and Quick Sessions. This is the trainer decision package, not closure of QA-09 or a production migration proposal. Approval of the exact guarded release 3 SQL and its tested recovery is separate.
- **Gym Visual 5.1.6-L:** Once requirements and release 3 are final, compile one canonical ID → matching Gym Visual video ID list, with unmatched rows explicit. Verify the actual apparatus, body position, ROM, knee angle, unilateral loading, jump/step intent and both approved band-chest setups. A bench fly cannot demonstrate the floor fly; a Farmer Carry cannot demonstrate the suitcase variation. Record male-model asset, paid-app licence/source and coverage for every published Program exercise. Missing required clips remain a G7 launch/copy-lock dependency; text stays available in the interim. Separate owner approval for any bulk order/spending.
- **Handoff:** Consolidated independent review is complete. #195 and unwired #196 are ready for exact-head merge approval; p5_1 and p5_2 are ready for individual gated production approval. p5_3 passed the SQL review and needs live settings/ACL preflight plus its own approval; p5_4 matches the blob at approved `7350b1b` and needs its own gated application decision after p5_3. Nutrition client fixes and final integration CI remain open. No PostgreSQL validation rerun. This handoff branch is the only branch updated by this review.

## Checkpoint 2026-12-10 (f) — Claude; owner approvals received for #195, p5_1, #196, nutrition fixes, release 3

Owner approvals (this session only): merge #195 at `11274e4`; apply ONLY p5_1 (SHA-256 `7d4feb78…434a`) via
tracked migration after Codex's read-only preconditions; merge unwired #196 at `b41acdf`; fix the two
demonstrated #192 bugs, then prepare #185 and one integrated main-targeted nutrition package (each needs its own
exact-head merge approval); guarded draft preparation of the ten release-3 exercises. p5_2/p5_3/p5_4, catalog
migration/publication, Gym Visual spend, activation, recovery execution and permission changes are NOT approved.

- **#195 merged** at exact head `11274e4` (verify green, 0 behind main) → main `b9d2464`. Protocol §8.3 now in force:
  this file is the one handoff record; one writer per branch; checkpoint before each substantial step.
- **Branch ownership (Claude):** #196 `feat/adaptive-p6-equipment-gate`, #192/#189 nutrition stack, #185, new
  release-3 draft branch, this handoff branch. Codex does not push to them until handed over here.
- **Next:** p5_1 read-only preconditions → apply → verify → record version; then #196 merge; then nutrition fixes;
  then release-3 draft.

## Checkpoint 2026-12-10 (g) — p5_1 NOT applied (precondition unverifiable); #196 merged

- **p5_1 held, nothing applied.** Read-only production preconditions on MM1 (PG 17.6.1, 2026-12-10 15:06 UTC) all
  matched: latest migration `20261205231336`; `program_routine_variants`, `mm_private`, helper, index/constraint/
  trigger names all absent; dependencies present; `profiles.equipment` absent (19 profiles); `workout_templates`
  (4) and `program_routines` (1) policy sets exactly as §0; `workout_templates_select` md5 `8e0f8696…ee10`; RLS on,
  not forced; file SHA-256 equals the approved `7d4feb78…434a`. Effective grants: default ACLs in `public` grant
  arwdDxtm/X to anon/authenticated/service_role (the SQL revokes then grants SELECT to authenticated; no default ACL
  on `mm_private`); nobody holds CREATE on `public` (PUBLIC, anon, authenticated, authenticator, service_role all
  false); anon/authenticated inherit from no other role; all `public` tables owned by `postgres` (BYPASSRLS), which
  will own the definer helper. **Could not verify: API exposed-schema exclusion.** `pgrst.db_schemas` is not a
  database setting here; the API host is blocked by this session's network policy and `get_project` returns no API
  config. The repo only states it as design intent. Per "stop if it cannot be verified", p5_1 was not applied.
  **Owner action (either):** confirm in Supabase → API settings that `mm_private` is not in Exposed schemas
  (default is `public, graphql_public`), or allow `igzvphmhyrdjjvzbxnuh.supabase.co` for this session so the
  `Accept-Profile: mm_private` probe can run. Then say "apply p5_1" again; preconditions will be re-run first.
- **#196 merged** at exact head `b41acdf` (verify green, `mergeable_state` clean, unwired) → main `3cf36aa`.
- **Next (Claude):** nutrition fixes on #192 (insert identity scoping; `values_modified` on failed extras read), #185
  prep against current main, then release-3 draft; Phase 6 integration continues on a new branch from main.

## Checkpoint 2026-12-10 (h) — nutrition: #185 prepared, integrated package #197 opened (Claude)

- **#185** (`test/pr159-food-plausibility`) now `ab72760` = old head + current main `3cf36aa`'s predecessor merge (no conflicts). GitHub `verify` green, `mergeable_state` clean. Local: eval 293/293, food 120/5 skip, exercise 241/241, unit tests 3,842 pass; the only 4 failures are `ai-food-parse` (SDK not installable here; CI installs it). **Ready for owner's exact-head merge decision** (separate from #197). #185 still carries its disclosed limits (label/alcohol heuristics, historic OFF identity).
- **#197 (draft, main-targeted)** `feat/nutrition-write-boundary` `3183f50`: #185 `ab72760` + #189 design (labelled historical) + #192 `2979274` + the seven non-evidence nutrition harness files from #193 `33c670e` + the two fixes. Fix 1: insert retry id scoped to the exact payload (`nu_boundaryInsertIds`); fix 2: failed extras read keeps the row's known `values_modified`. 3 new tests fail on old code, pass on new. Recorded in release doc §7c. No SQL / DB-facing contract / harness behavior changed → PostgreSQL 17.6 evidence carried forward, not rerun. Local: 3,899 pass (same 4 SDK failures), eval/food/exercise unchanged. **CI on this exact head not yet read; merge only after #185 merges, then re-read CI on the final head.** Feature scope frozen. #192/#189/#193/#190/#191 are not merged; #197 supersedes them for main (#192's own branch does not carry the two fixes by design).
- **Owner:** Claude (#185, #197). **Next:** release-3 exercise draft (new branch), then Phase 6 draft wiring.

## Checkpoint 2026-12-10 (i) — catalog release 3 draft #198; #197 CI green (Claude)

- **#197** head `3183f50`: GitHub `verify` = success. Awaiting exact-head merge approval (after #185 merges, its diff shrinks and CI is re-read on the final head).
- **#198 (draft)** `feat/catalog-release-3-draft` `309f96c`: ten approved exercises (177 -> 187), alias `step up` dropped from Dumbbell Step-Up, Band Chest Press text for both setups. Pending SQL + recovery in `supabase/pending/` (NOT applied; SHA-256s in `docs/adaptive-programs-catalog-release-3.md`). Dry-run on a local PG 16 replica: FRESH, REPLAY, recovery, recovery replay, five aborts all as designed. Local: exercise strict 259/259, eval 293/293, food 120/5 skip, `npm test` only the 4 SDK-missing `ai-food-parse` failures. PR `verify` to be read.
- **Open decisions (owner):** approve exact SQL before any apply; confirm four equipment-free ids; Box Jump -> Step-Up one-way bridge (not encoded); trainer check of Bodyweight Good Morning "related" cap and Back Extension as Best. Catalog migration, publication and Gym Visual need separate approval.
- **Still blocked:** p5_1 (API exposed-schema exclusion unverifiable; see (g)).
- **Owner:** Claude (#185, #197, #198, Phase 6 branch). **Next:** Phase 6 draft integration on a new branch from main (activation off).

## Checkpoint 2026-12-10 (j) — Phase 6 draft #199; #198 CI green (Claude)

- **#198** `309f96c`: `verify` = success. Draft, not applied. Awaiting the owner decisions in (i).
- **#199 (draft)** `feat/adaptive-p6-draft-integration` `339a1cb`: `session-equipment.js` + `workout.html` seam; `ADAPTIVE_EQUIPMENT_GATE = false`. One context drives Swap, picker rows and "+ Add", Favorites/Recent, the fallback list and the final Add/Swap commit; flag + adaptive + `entitled === true` required; setup override validated first; NULL vs `[]` kept distinct; customs and unresolved names never proven. Local: `npm test` 3801 pass / only the 4 SDK-missing failures, eval 293/293, food 120/5 skip, exercise 241/241. CI to be read.
- **Not built (gated):** variant loading, `profiles.equipment` read (column absent until p5_2), Profile checklist, today-only switch UI.
- **Approvals pending (owner):** exact-head merges of #185 and #197; catalog release 3 SQL/migration/publication/Gym Visual; p5_1 API-exposure confirmation; decisions listed in (i) and #199 (customs excluded in restricted sessions; home profile without dumbbells gets the equipment-free setup).
- **Owner (agent):** Claude on #185, #197, #198, #199. **Next:** read CI on #199; then wait for approvals.

## Checkpoint 2026-12-10 (k) — Codex delta review

- Recovered Claude's entries through (j) at `fbcf989`; Codex is writing the handoff for this review. Feature branches remain review inputs. Confirmed GitHub's merged records and ancestry: #195 `11274e4` → `b9d2464`, #196 `b41acdf` → `3cf36aa` (current main).
- Exact-head Continuous Evaluation is green on #185 `ab72760` (48577995961), #197 `3183f50` (48578688915), #198 `309f96c` (48583023737) and #199 `339a1cb` (48584500224). #185's exact head is behind the #196 merge, despite the earlier clean status. Verify the final integration against current main before an owner merge decision.
- Next: nutrition delta and targeted browser-state tests, catalog payload and coaching review, then Phase 6 wiring. The p5_1 exposed-schema hold carries forward. No production action authorized.

### Nutrition delta decisions — #185 and #197

- **#185 first.** `ab72760` adds the upstream #194/#195 changes; the #185 nutrition runtime, serving edit and schema are unchanged from the PG 17.6 tested `a20d572`. Full `verify` succeeded at `ab72760` (48577995961). GitHub reports mergeable but current main `3cf36aa` adds #196 and the branch is behind it. Bring forward that base and get `verify` on the final head under the existing branch-protection policy, then obtain owner approval to mark ready and merge that exact head. No database re-run for this upstream-only delta. Customers will see inaccurate panel/known-identity stays blocked at acceptance, community provenance retained in supported flows, and serving edits rescale stored totals. Legitimate borderline foods may be refused, identity-free history stays unrecognized, and legacy edits still have the disclosed concurrency limitation. #159/#187 are included; skip separate merges.
- **#197 held.** The SQL, server route, core wire contract and pending migrations are unchanged relative to #192 `2979274` / tested runtime `f726411`. All seven extracted harness blobs match #193 `33c670e`. Carry the existing PG result forward. Full CI at `3183f50` passed, but 10 focused Node checks against shipped function bodies (synthetic transport and revisions) yielded five passes and five failures.
- **Retry blockers.** Stable-provider identical retry survives response loss, changed entries and sequential identical saves get distinct IDs. For a manual insert with a reusable-food write, a lost successful response leaves a new `food_revision`; that refreshed revision is part of the fingerprint and makes an identical retry insert a second log. Two independent simultaneous entries with the same full payload share one ID and silently collapse. Saved Meal and AI Quick Log loops restart from item 0; completed keys were deleted, and identical positions can consume each other's pending IDs. Focused tests found duplicate rows for batches with repeated or distinct payloads. Assign one operation ID per logical add intent and one per batch position, reuse the original request after an ambiguous response, and retain progress/IDs across retry of that batch. A genuinely changed entry gets a separate intent. This can be fixed on the client using the existing RPC deduplication contract.
- **Provenance fix passed.** A returned read error and a thrown optional-read failure both preserve the known modification marker for USDA and OFF, strip provider identity on the personal snapshot and retain legacy unknown history. Merge #197 only after verified #185 and resolution of the retry blockers, with a refreshed main integration diff, CI and separate exact-head owner approval. Both boundary flags stay off. Repeat PG testing only if the fix materially changes SQL, the DB-facing contract or harness behavior.
- Next: catalog trainer decisions, migration and recovery review.

### Release 3 review — #198 `309f96c`

- Exact-head verify green (48583023737); replayed the 12 focused Node tests and confirmed both generated files and SHA-256s `ce7162a0…19e0` / `610ca18a…92fe`. Ten stable, unique IDs and normalized aliases were checked against the 177-row baseline. The existing Dumbbell Step-Up keeps its ID and explicit aliases. “Step up” asks weighted vs. unweighted. No history IDs are rekeyed.

| Addition | Trainer disposition |
|---|---|
| Suitcase Carry | Approve unilateral core/bracing, grip and trap emphasis with one dumbbell, distance and both sides. Related to Farmer Carry in shared classification; the default Swap primary-muscle filter currently omits that pair. No need to broaden Swap for it. |
| Standing Band Hip Adduction | Approve the adductor target and controlled standing version, close to the machine with a different setup. Needs a low anchor and a secure ankle strap or band suited to the ankle. Align eligibility/setup guidance with that attachment; the current generic bands-plus-anchor check alone does not establish it. |
| Bodyweight Step-Up | Approve quads/glutes, controlled reps and stable low elevated surface. Never equipment-free. Weighted Step-Up is a close movement match with different loading. Add **one-way Related** Box Jump → Bodyweight Step-Up in the shared recommendation path, with “No jump; changes power intent.” Keep reverse unavailable and keep this out of automatic substitution for required power work. Preserve the generally symmetric classifier. |
| Standing Bent-Knee Calf Raise | Approve calf/soleus emphasis, floor setup and fixed knee bend. Make wall/counter contact explicitly optional, then allowlist. Loaded seated and straight-knee versions remain Related where offered. |
| Band Face Pull | Approve rear delts/upper back, with a secure head-height anchor, light tension, controlled return and band inspection. Close/direct cable analogue in movement; retain the explicit safe anchor setup. |
| Band Glute Kickback | Approve a controlled hip extension, direct cable analogue, with secure low anchor and suitable ankle attachment. Same equipment-contract issue as the adduction row. |
| Bodyweight Donkey Kick | Approve equipment-free glute exercise with optional knee padding. Recommend Related for loaded cable/band kickbacks because supported bent-knee position and loading differ. Current cable → Donkey Kick appears as Best; preserve the clear lighter-work distinction in the recommendation. |
| Side-Lying Hip Abduction | Approve equipment-free glute/abductor work, stacked hips and controlled range. Close to machine/band abduction for action with position and loading changed. |
| Floor Dumbbell Fly | Approve chest fly with two dumbbells, shorter floor-limited range and light controlled setup. Close to bench fly; no generic flat-bench fly alias move. |
| Bodyweight Good Morning | Approve equipment-free hamstring/glute hinge drill. Best with Back Extension currently comes from the generic same-pattern/force/region fallback, not an explicit reviewed pair. I recommend **Related** for Back Extension (bench-supported/resistance profile differs) and an explicit technique-vs-loaded prescription distinction for barbell Good Morning. Keep the existing loaded RDL/deadlift/swing cap. |

- **Band Chest Press** stays one ID. Reviewed anchored chest-height/secure door setup and band wrapped across the shoulder blades below the neck, under the arms, with a firm grip and band inspection. #198 leaves the gate anchor-only; #178 supplies bands-only OR bands+anchor. Ship compatible copy and gate in code/data order so the wrapped setup never appears as eligible ahead of its safe instructions and a suitable band. No band or anchor-only remains ineligible. A door orientation that pulls it closed is appropriate.
- **Hold exact production SQL approval.** FRESH takes the catalog lock, verifies full baseline/counts/IDs and exact old values/alias uniqueness, inserts ten, and verifies exact rows plus two guarded edits. REPLAY verifies a complete applied state; partial/drift aborts. Recovery removes the fixed IDs and restores alias/text only while unused; it locks known referencing tables, but should also lock the optional variants table before checking JSON references if it exists (or serialize variant writes). Existing exercise trigger advances the two touched `updated_at` values on apply and recovery; code deliberately exempts these, so the PG16 “byte-identical” report cannot establish production timestamp restoration. Recovery should document content restoration and that a fresh re-application after recovery requires a newly verified baseline if the timestamps changed, and refuse deletion of materially edited additions. Deploy catalog-aware code before data, since the SQL immediately exposes active rows to reads under current catalog policy; avoid the SQL-first split in the draft doc. Release 3 does not reopen the live A–F decisions.
- **One targeted PostgreSQL 17.6 run is needed on the revised exact pair** before production approval. Use the existing approved full reference fixture/schema and triggers to validate FRESH with the actual hash, REPLAY, recovery (including timestamps and referenced refusal) and drift with no writes. The PG16 synthetic run repinned the full-row digest and is useful logic evidence. Earlier PG17.6 runs did not execute these files. No further infrastructure audit.
- Owner approval now is for the coaching/equipment dispositions and revisions. Seek a later exact-head merge decision and a separate tracked SQL approval with final SHA-256s and preflight; recovery and Gym Visual stay separate.
- Next: #199 page tests and Phase 6 implementation order.

### Phase 6 integration — #199 `339a1cb`

- Exact-head verify green (48584500224). Ran 17/17 session tests, 33/33 existing page tests, plus three targeted page checks (fallback passed, two failures below). With the session module loaded, Swap ranking, picker search/browse and custom Add, Favorites/Recent, fallback filtering, and final Add/Swap call the same eligibility rule. With the flag off, legacy workout, template and history paths retain behavior; designated Bodyweight Foundations/Fat Loss remain equipment-free. NULL preserves existing gym/bodyweight answers; legacy home with no known equipment prompts. Explicit `[]` means owns nothing and overrides legacy gym access. Unverified custom entries remain excluded in restricted sessions; manual workouts and Routine editing retain them.
- **Blockers before approving the integration candidate.** (1) The dumbbells minimum is a Program variant prerequisite. Applying it in `fromInventory` and the Home override sets a bands-only profile to the strict equipment-free picker. The page test confirmed that Band Bicep Curl was both hidden and denied at commit despite `ProgramVariants.canPerform` accepting it. Split variant selection from manual exercise eligibility: a Home inventory uses the shared predicate with what the member owns, even when no home variant is available or a fallback plan has been chosen. Explicit empty inventory still offers only proven equipment-free rows. An explicit Bodyweight setup and designated equipment-free Programs remain a strict allowlist, even with a gym kit. (2) When `SessionEquipment` alone fails to load, the page's `sessionGate()` returns null and `gateRestricts()` protects only designated Programs. An enabled adaptive home session offered and tried to commit Chin-Up. Block adaptive selections on dependency failure with a clear message; retain existing flag-off fallback. These failures are dormant with the shipped flag off.
- **Shortest implementation sequence:** first fix and test the two gate issues with the flag off. Then build one authorized session context and Profile checklist against fixtures, preserving NULL/empty and an immutable in-progress workout. Connect Profile storage after owner-approved p5_2 only. While p5_1 is held on the API-schema precondition, develop the loader on existing fixtures. Once p5_1 → p5_4 are individually approved/applied, wire one entitled Train/Workout loader using stable session/variant identity and the #182 plan contract (frequency, length, equipment, experience), with the scheduler choosing the authored plan and each exercise gate using the effective inventory. Real customer-role reads need a separate access/publication decision because p5_4 stages private Routines. Add the today-only setup switch at the existing session-start/length surface, without writing the profile or mutating a workout already under way. Keep the default off and use a separate, approved test-account gate for Phase 7 device, entitlement, resume and rollback verification before any rollout decision. Release 3 can proceed independently of the pilot while its approved payload uses the release-2 catalog.
- **Handoff:** Codex delta review complete. Owner approvals on current review inputs: #185 is next after base refresh/green exact-head CI; #197, #198 and #199 need the scoped corrections above before merge approval. No feature branch changed and no production action taken.

### (l) Claude — retry fixes + refresh (2026-12-10)

- **Owner: Claude (feature branches below).** #185 refreshed: merge of current main (`3cf36aa`) gives head `b446a08eef05e4d57afee1540c9d12b4db22754f`, no conflicts, exact-head `verify` green. Approval-ready; still draft; not merged.
- **#197** `feat/nutrition-write-boundary`: retry fixes pushed (client only, no SQL/route/harness change, so the PostgreSQL 17.6 evidence carries forward). One id plus the ORIGINAL request per add intent and per batch position (Saved Meals, AI Quick Log, Copy Yesterday); concurrent saves never share an intent; a failed save hands its intent back; definite refusals drop the record, ambiguous failures keep it. Provenance fix untouched. Both flags stay off. 28 client tests (seven new ones fail on the previous code). #185 and current main merged in. Head and CI recorded in the next entry.
- Next: #198 revisions (trainer decisions, safeguards, one PG 17.6 run), then #199 gate fixes and the Phase 6 milestone.

### (m) 2026-12-10 — blocker fixes executed (agent: Claude Code)

- **#185** `test/pr159-food-plausibility` head `b446a08eef05e4d57afee1540c9d12b4db22754f` (main merged in), `verify` green. Approval-ready; merge needs Effi's exact-head approval.
- **#197** `feat/nutrition-write-boundary` head `09aa4303fcdbb69f1ac689686fe5a7db4cd94b11`, `verify` green, both flags off, includes #185. Retry fixes: one id per logical add intent and per batch position; the original request is replayed across ambiguous responses; a saved batch position is never re-sent; identical simultaneous entries stay separate. Provenance fix kept. 28 client tests (7 fail on the old code). PG evidence carried forward: no SQL or DB contract changed. Merge after #185, separate exact-head approval.
- **#198** `feat/catalog-release-3-draft` head `d70cd4524ef20b23bca8d5ff0ab3f2bbb132b6a2`, `verify` green (an earlier run failed only because a `node_modules` symlink was committed by mistake; removed, SQL untouched). Final hashes: SQL `8a87219bf8cd01fc10f2fdd3fba1829378553844c5b0a57d0a9f694f754f66c3`, recovery `a5d71a2bedd999a8200c46eac42d5ed61daf76018f2f70f70250714bec237d81`. Trainer decisions all implemented. Band Chest Press gate stays anchor-only here: order is code, then data, then #178. Local PG16 replay passed; **PG 17.6 validation NOT run** — no 17.6 workflow or fixture infrastructure exists in the repo and the 177-row fixture export needs approval. Nothing applied to production.
- **#199** `feat/adaptive-p6-draft-integration` head `4b6e1a805a2eef3dc69f6023e3008638545bbe3f`, `verify` green. Gate fixes (`2dc5db3`): variant selection separate from per-exercise eligibility (bands-only home keeps band exercises); adaptive session fails closed if `SessionEquipment` fails to load. Milestone: `equipment-checklist.js` + Profile card, `session-loader.js`, Train today-only setup chips. All off (`ADAPTIVE_EQUIPMENT_GATE`, `PROFILE_EQUIPMENT_CHECKLIST` false); no storage writes.
- **p5_1** still HELD (owner must confirm `mm_private` is not in the exposed API schemas).
- **Next:** wait for owner decisions; real variant rows and the equipment column need p5_1–p5_4 approvals.

### (n) 2026-12-10 — Codex milestone review and authorized #185 merge

- Recovered (m) at `03bdf67`. Verified #185 `b446a08` contains current main `3cf36aa`, with no nutrition changes since previously reviewed `ab72760`; `verify` passed (48587689995). Effi approved that exact head. Marked ready and merged with an expected-head guard → `03d477b027df5b81c6a63ae24c7ff583fcf46cb1`. Normal production deployment verification pending. No other merge or production action taken.
- Next: focused #197 retry checks and post-#185 integration, one draft catalog validation adaptation in the existing private fixtures repo, and #199 milestone checks. Prior PG 17.6 evidence carries forward. The approved fixture and reviewed container infrastructure already exist.

### Milestone checks — nutrition and Release 3

- **#185 deployment:** Vercel reports “Deployment has completed” on exact main commit `03d477b` (deployment D9jqqAY6ifiKZF78QALdEP3Mq24N). The production domain responded and redirected the unauthenticated Nutrition page to its member sign-in. Direct browser asset verification was blocked; no authenticated production write was attempted.
- **#197 `09aa430`: hold final integration.** Twelve retry-focused tests pass: original request/revision retained for ambiguous manual response, simultaneous identical manual intents separate, changed inputs distinct, ordinary Saved Meals/AI/Copy batches resume and definite refusals reread. Two focused independent checks still reproduce the *same batch-retry blocker*: a two-item Copy Yesterday retry after an optional-read failure changes derived payload fingerprints and stores four rows instead of two. A 201-position Saved Meal evicts its own completed records and the retry stores 402 rows. Snapshot each batch's operation/positions once and keep active progress separately from the bounded cache; use the original request for uncertain positions. Both flags stay off; no branch/head changes. The #185 payload already exists in #197's ancestry, so after the client-only fix bring in post-merge main and get fresh exact-head CI. SQL, RPC and prior PostgreSQL evidence carry forward; no infrastructure rerun.
- **#198 PG17.6 fixture correction:** the existing private repository has the approved 177-row `c029b17530c20f0a255b56699ed65c6ef9908b68` fixture and reviewed isolation. Prepared branch `ci/catalog-release3-validation-draft` at `9f1131d1029e971648c4e007745f9cf6fc54510a` on fixtures `d72406b`. One manual workflow adds a Release 3 workload to the existing host/container/staging flow. It restores the real fixture with the reviewed trigger/auth dependency code, verifies FRESH, REPLAY, recovery, timestamp advances, recovery replay, fixture drift and edited/in-use refusals. Recovery reference rows are synthetic. It carries the exact migration/recovery hashes in (m), uses the existing pinned PG17.6 image and unmodified isolation probes/inspect checks, and emits an exact success marker and allowlisted provenance only. No workflow dispatch or fixture export. Syntax and synthetic-variant regeneration passed offline; workflow execution remains pending approval.
- **Exact workflow approval required:** review the six-file fixture candidate at `9f1131d` against current fixtures main, approve merging that exact draft separately from any run, then Effi alone dispatches `validate-catalog-release3.yml` once from `main`, input `catalog_sha=d70cd4524ef20b23bca8d5ff0ab3f2bbb132b6a2`. Both actor fields must be `effinett`; no new secrets or permission changes. Result must show `release3_pass=1`, `complete=true`, expected fixture/image, runner commit and exact SQL hashes before any separate production approval. Existing Phase 5/nutrition runs stay intact.
- Next: finish the focused trainer and Phase 6 checks, then close the review checkpoint.

### Milestone disposition — #198 and #199

- **#198 `d70cd45` trainer/recovery delta passes** (9 focused Node checks and exact SQL bytes hashed). Box Jump → Bodyweight Step-Up is directional Related with a no-jump note, excluded from authored plan replacement; the hinge drill and loaded kickback caps are correct; optional support/padding and the stable step requirement match their equipment gates; the anchored band hip movements require the ankle strap. Chest Press text covers both safe setups, with compatibility deliberately staged code → catalog data → separate #178 decision. Recovery locks the optional variants relation before counting references and rejects edited additions. Keep production SQL approval gated on the single pinned PG17.6 result. Prior catalog decisions carry forward.
- **#199 `4b6e1a8` approval-ready as the flags-off milestone**, with a separate owner exact-head merge decision. 29 checklist/loader/today-only checks and 11 focused eligibility/page regressions green. Bands-only Home retains compatible picks, the active page fails closed without its session module, and designated equipment-free Programs keep the strict list. Profile saves changed equipment once with existing gym access, holds stored values on errors, and distinguishes unanswered NULL from explicit empty. The setup selector only carries a choice into Start/the same workout's local resume; active workout guard and pure loader preserve the started setup. No customer-visible adaptive change while flags are off.
- **Next Phase 6 milestone:** wire the existing pure SessionLoader into real Train preview and Workout Start/Resume once p5_1–p5_4 and entitled access are authorized. The page currently never calls loadSession/build, never populates sessionProfile/variant rows, and stores only the requested setup in local state. Connect an owned profile, entitled variant lookup and #182 serialized plan at one session entry point. Validate setup/eligibility before inserting; persist or rehydrate the resolved session identity and setup from the workout on resume, and keep Profile choice separate. Test profile changes and a second device during an active workout, entitlement failures and a flag-off rollback on approved test data. Keep flags false until a separate owner activation decision. p5_1 still needs API exposed-schema evidence.
- Only #185 merged. Fixtures draft awaits review, merge and run authorization. Nutrition integration awaits the client-only retry correction. No new workflow dispatch, production migration, activation, permission change or fixture export performed.

### 2026-12-10 — Codex implementation and conditional merge checks

- Recovered checkpoint `e5b6f44`. Codex owns the #197 fix and integration refresh for this work. Current main `03d477b` includes live #185. #197 `09aa430` and #199 `4b6e1a8` predate the merge commit. Owner approved #199 only at that exact head if required CI covers current main. Any refreshed head needs a new decision.
- Owner conditionally approved fixtures draft `9f1131d` after focused runner checks and the existing synthetic safety rehearsal. The real-fixture Release 3 dispatch stays separately approval-gated. Next: prepare and verify all three milestones.

- Fixtures draft opened as private PR #7. Synthetic rehearsal 48597650835 failed on its stale `container-host.sh` SHA check before the container ran. Updated only that exact hash pin, yielding `296f29045fee5d14f83914e7deddadba5454d82d`. Focused shell/pin checks passed, including 326 errexit cases, 9 workload fail-closed checks, 47 rejected inspect deviations, and matching generated synthetic scripts. The revised exact-head synthetic-only rehearsal (48597901127) passed. Approval at `9f1131d` does not authorize merging the refreshed head. Wait for Effi's exact-head decision. No real fixture run.
- #197 batch retry implementation and 29/29 client tests pass locally. Copy Yesterday snapshots all meals before any write; batch records retain original requests and completed positions until resolution, independently of the single-add cache. Regressions exercise optional reads failing on retry and 201 items across the modal TTL. Scope stays client-only with both flags off. Next: push #197 with post-#185 main in its ancestry and confirm exact-head CI. #199 also needs an integrated candidate because its approved head is behind main.

- Pushed #197 `9f5618eb2d108206a58c52bfc211c7cf99825963` and #199 `60440c38bb9321368c8019ea5a21e4dd71922123`; each contains post-#185 main `03d477b`. #197 relative to `09aa430` changes only the two client entry-point files, regression tests and release note. #199 preserves the reviewed runtime/test files byte-for-byte; retained main's `AGENTS.md` after auto-review rejected creating a regenerated instruction blob. The overlapping architecture additions merged cleanly, and the equivalent module descriptions remain there. Neither PR is merged; new exact-head CI pending.

### Final approval package for refreshed heads

- **#197 ready for separate merge approval** at `9f5618eb2d108206a58c52bfc211c7cf99825963`. Exact-head `verify` passed (48599014426). Unfinished batches retain a serialized snapshot and per-position state for the lifetime of the operation in the open page. Copy Yesterday retries use the original snapshot regardless of later optional read failures; large batches never use the bounded modal cache. Regressions cover the two failures, including the 201-item case beyond the modal expiration window. Intentional repeats, prior manual retry behavior and provider/personal provenance remain covered. This head contains #185 and remains flags-off. No SQL/RPC/harness changes. The prior PostgreSQL 17.6 evidence still applies.
- **#199 ready for renewed exact-head approval** at `60440c38bb9321368c8019ea5a21e4dd71922123` (48599175966). CI covers integration with `03d477b` and both adaptive flags are false. Main's AGENTS.md was retained because automatic review rejected the regenerated instruction blob; the architecture file records the same module details. The exact previously approved head is behind main and was not merged.
- **Fixtures #7 ready for renewed exact-head approval** at `296f29045fee5d14f83914e7deddadba5454d82d` (synthetic rehearsal 48597901127). Only the synthetic workflow runner hash pin differs from the originally approved candidate. After that exact workflow merge, request separate permission for Effi to dispatch `validate-catalog-release3.yml` once on private fixtures `main` with `catalog_sha=d70cd4524ef20b23bca8d5ff0ab3f2bbb132b6a2`. Verify `release3_pass=1` and `complete=true` with the expected image, fixture, runner and SQL hashes. No real-fixture run was requested or started.
- No merges in this round, production writes, activation, permission changes, or fixture exports. Future owner decisions remain exact-head gated.

### Exact-head approvals and merge attempts

- Effi approved #197 `9f5618eb2d108206a58c52bfc211c7cf99825963`, #199 `60440c38bb9321368c8019ea5a21e4dd71922123`, and private fixtures #7 `296f29045fee5d14f83914e7deddadba5454d82d`. Live reads confirmed each exact head was current with its main base (`03d477b` app, `d72406b` fixtures) and its required workflow succeeded (48599014426, 48599175966, 48597901127 respectively).
- GitHub connector ready-for-review calls returned “Action failed” and expected-head merge calls returned internal error (-32603). Follow-up reads show no merges. The shell fallback has invalid GitHub authentication and a refused proxy connection. Both mains remain unchanged. No deployment resulted from this round. No feature flag, workflow dispatch, or production change. Check the still-approved app head against main again after the first app merge, because any refresh needs new exact-head approval.
- **Separate dispatch approval, pending fixtures #7 merge:** authorize `effinett` to run `validate-catalog-release3.yml` once from private fixtures `main`, with `catalog_sha=d70cd4524ef20b23bca8d5ff0ab3f2bbb132b6a2`. Existing fixture `c029b175`, pinned PostgreSQL 17.6 image and migration/recovery hashes in (m) apply. Verify `release3_pass=1`, `complete=true`, and exact provenance in sanitized evidence. Do not dispatch before merge and separate approval.

### (n) 2026-12-10 — approved merges executed (agent: Claude Code)

- Recovered `aedcf31`. Each approved head was verified live as current, `verify` green, mergeable clean, before merging via REST with an expected-head guard (the earlier connector failure did not recur).
- **#197** `9f5618eb…` squash-merged → main `f11ddcc244fdf415106d4f10222955e594db89b9`. Vercel deployment completed. Main `verify` on that commit was cancelled by the next push (superseded), not failed.
- **#199** `60440c38…` (head unchanged after #197). Main had moved with nutrition-only files; a local trial merge of current main onto the head merged cleanly and the full suite passed except the 4 known SDK-missing `ai-food-parse` tests (CI has the SDK). Squash-merged → main `d0b57d5f8614004d094e6a962e8073b4a1e3ba06`. `verify` success, Vercel deployment completed.
- **Flags:** `NU_WRITE_BOUNDARY` is set nowhere; `ADAPTIVE_EQUIPMENT_GATE` and `PROFILE_EQUIPMENT_CHECKLIST` are `false` on main. No activation.
- **Fixtures #7** (`muscle-motivation-test-fixtures`) `296f2904…` squash-merged → fixtures main `65d87d7e41bcaf7f95512d94c1942f8e61e53219`. Rehearsal 48597901127 green; no workflow runs started by the merge. Repo was attached to this session with add_repo for the merge only.
- **Pending owner approval:** one dispatch of `validate-catalog-release3.yml` from fixtures `main`, input `catalog_sha=d70cd4524ef20b23bca8d5ff0ab3f2bbb132b6a2`, by `effinett`. Nothing dispatched.

### (o) 2026-12-10 — Release 3 PostgreSQL 17.6 validation result (agent: Claude Code)

- Dispatched **once** by `effinett` (actor and triggering actor both `effinett`) from private fixtures `main` `65d87d7e41bcaf7f95512d94c1942f8e61e53219`, input `catalog_sha=d70cd4524ef20b23bca8d5ff0ab3f2bbb132b6a2`. Run `48609836632`, job `149378852253`: **completed, success**, all steps green including the container validation and the evidence upload (which runs only if validation passed). No other dispatch.
- What the workflow itself enforces before it can succeed: input equals the allowlisted catalog sha; fixture checked out at `c029b17530c20f0a255b56699ed65c6ef9908b68` (177 rows) and verified; image pinned by digest `postgres@sha256:45cd22f8d32e189d245403954882f88e7a8714301fda80dab6da90f1265b25a3` (the approved PostgreSQL 17.6 image); the staged catalog checkout must equal the sha; container script must exit 0; summary must contain `complete=true`; the summary must contain only allowlisted lines; provenance lines are written with the migration hash `8a87219b…66c3` and recovery hash `a5d71a2b…7d81` (the final hashes from (m)) and the runner commit.
- **Limit of my verification:** the sanitized `summary.txt` is an Actions artifact (`catalog-release3-evidence`, id 16435044480) and this session's network cannot download artifacts, so I did not read `release3_pass=1` / the printed runner commit directly; I rely on the guards above passing. To read it: run page → Artifacts → `catalog-release3-evidence`.
- Disposition: Release 3 SQL and recovery are validated against the real fixture on the pinned image. Nothing applied to production.

### Catalog Release 3 approval package (for Effi)

1. **Code first:** #198 head `d70cd4524ef20b23bca8d5ff0ab3f2bbb132b6a2` (verify green) holds the catalog-aware code, data files and recovery; main currently has the earlier #197/#199 and not #198. Merge #198 (exact-head approval) so the deployed code understands the new rows before data exists.
2. **Data:** apply `phase_439h_home_catalog_additions_3.sql` (sha256 `8a87219bf8cd01fc10f2fdd3fba1829378553844c5b0a57d0a9f694f754f66c3`) via `apply_migration` — 177 → 187 exercises. Needs your separate approval; recovery file sha256 `a5d71a2bedd999a8200c46eac42d5ed61daf76018f2f70f70250714bec237d81` stays staged, not executed.
3. **Then #178** (Band Chest Press gate) — only after the data is applied.
4. Publication of any Program and the Gym Visual stay separate decisions. Flags remain off.

### (p) 2026-12-10 — Release 3 shipped and applied (agent: Claude Code)

- **#198** `d70cd45…` merged after confirming current-main compatibility (trial merge onto main `d0b57d5`: full suite green except the 4 local SDK-missing tests; exercise strict 259/259) → main `7d8f338aa04d755726ec417f699f95cebcfacf98`. `verify` success and Vercel deployment completed before any data change.
- **Production catalog applied** via `apply_migration` (project MM1, PostgreSQL 17.6.1): migration `20261210183917 phase_439h_home_catalog_additions_3`, body byte-identical to the approved file (sha256 `8a87219b…66c3`, verified before sending). Preconditions checked first: 177 rows, `Band Chest Press` the only existing name among the new ones, release 2 the latest migration. The migration's own guards (md5/fingerprint) passed and it committed.
- **Verified live:** 187 rows, 64 Bodyweight, sorted-id md5 `77ff364e3477aeb2761242c3a23a7c15` (matches expected), all 10 new ids present, `step up` alias removed from Dumbbell Step-Up. Recovery SQL not executed.
- **#200** (docs, `7e09647`, `verify` green, not merged): survey now reads the full 187 catalog (gap exercises 28 → 24), release-3 doc status = applied, Phase 5 storage notes updated (p5_4's 51 referenced exercises are all original rows, so prior evidence carries forward).
- **#178** prepared at `d8c81fef6be43ce21a1312c5f33d32c512648f6c`: merged current main (one test-file conflict resolved by keeping both tests), updated the release-3 sequencing test to assert the final bands-only-or-bands+anchor gate; `verify` success, mergeable clean. Awaiting separate exact-head approval.
- No other merges, flags, activation, recovery or production changes. p5_1 still held.

### (q) 2026-12-10 — #178 and #200 merged; Phase 5 preflight updated (agent: Claude Code)

- Before merging #178, confirmed live in production that Band Chest Press carries both setups ("Anchored:" and "Wrapped:" in instructions, "never on your neck" in tips). Both heads were current with main `7d8f338`, mergeable clean.
- **#178** `d8c81fef…` squash-merged → main `cca7f4f5f96c0efa6684214adaa4cfea74465858` (its `verify` was superseded/cancelled by the next merge; the head's own `verify` had passed). Bands-only OR bands+anchor gate is now live in code.
- **#200** `7e09647f…` merged after a trial merge onto the post-#178 main (survey regenerates identically; full suite green except the 4 local SDK-missing tests) → main `96483a902c6291bce255f5c652f1ffb82bdd252b`: `verify` success, Vercel deployment completed. The #178 deployment also completed.
- **PR #201** (`4afccf7`, docs only, awaiting CI/approval): Phase 5 approval preflight now names latest migration `20261210183917` and the 187-row catalog (md5 `77ff364e…7c15`); roadmap marks release 3 RELEASED. No p5 SQL changed and no safeguard weakened: the p5 files check only their own objects and p5_4's 51 referenced exercises, all original rows. Prior 94/94 evidence carries forward.
- No other merges, migrations, activation or publication. p5_1 still held pending the `mm_private` API-exposure confirmation.

### (r) 2026-12-10 — #201 merged (agent: Claude Code)

- #201 `4afccf7f…` (head current with main `96483a9`, `verify` success) squash-merged → main `ebd3a68f85ddf8068de04b6c024a62afc7f84895`. Docs only: Phase 5 preflight now names migration `20261210183917` and the 187-row catalog; roadmap marks release 3 released. No SQL changed. Merge-commit `verify` and Vercel status recorded in the chat report.
- Nothing else merged, applied, activated or published. p5_1 still held pending the `mm_private` API-exposure confirmation.

### (s) 2026-12-10 — p5_1 applied to production (agent: Claude Code)

- **Owner evidence:** Data API exposed schemas are exactly `graphql_public` and `public`; `mm_private` is not exposed. "Automatically expose new tables" is ON (not changed). This setting lives in the API config, not the database, so I could not re-read it by SQL; it rests on the owner's manual check.
- **Applied** via `apply_migration` (MM1, PostgreSQL 17.6): `20261210192956 phase_439h_p5_1_program_routine_variants`, body byte-identical to the approved file (sha256 `7d4feb78…434a`, verified). Preconditions re-read immediately before: latest migration `20261210183917`, 187 exercises, table/schema/helper/index absent, `profiles.equipment` absent (19 profiles), dependencies present, `workout_templates` and `program_routines` policy sets and RLS exactly as in the #201 preflight, `workout_templates_select` md5 `8e0f8696…ee10`.
- **Verified after:** table exists, **0 rows**, RLS on (not forced), owner `postgres`, one policy `program_routine_variants_read_entitled` (SELECT, `{authenticated}`), one non-internal trigger (`updated_at`). **Effective grants despite auto-exposure:** `anon` has no table privilege at all; `authenticated` has SELECT only and no column-level INSERT/UPDATE; `service_role` has full privileges (default, bypasses RLS). Table ACL `{postgres=arwdDxtm, service_role=arwdDxtm, authenticated=r}`. Helper `mm_private.platform_routine_published(uuid)`: owner `postgres`, SECURITY DEFINER, `search_path=public, pg_temp`, STABLE, body as reviewed, EXECUTE only for `postgres` and `authenticated` (anon and service_role cannot). Schema `mm_private`: USAGE only for `authenticated` (not anon), contains zero relations, only the one function. Migration history shows the new version last.
- Nothing else applied. Recovery not run. p5_2 not applied.

### p5_2 approval package (separate approval needed)
- File `phase_439h_p5_2_profiles_equipment.sql`, sha256 `99a31f29058c4287b0fe954ca5de9760536b50627700841a509a3a9879489d10`; recovery `e7c6b0e3…e197` (staged, not run). Adds one nullable `profiles.equipment text[]`, no default, every existing row NULL; one DO statement, REPLAY-safe. No policy or grant changes: written under the existing own-row profile policies. Nothing reads it until phase 6, behind the off flags.
- Preconditions to recheck immediately before: latest migration `20261210192956`; `program_routine_variants` present with 0 rows as verified above; `profiles.equipment` absent; `profiles` RLS on and not forced.
- Auto-exposure note: a new column on `profiles` inherits the table's existing grants. Check that effective `anon` access to `profiles` is unchanged after (table-level grants, no new column-specific grant).

### (t) 2026-12-10 — p5_2 applied to production (agent: Claude Code)

- **Applied** via `apply_migration`: `20261210193146 phase_439h_p5_2_profiles_equipment`, body byte-identical to the approved file (sha256 `99a31f29…9d10`, verified). Preconditions re-read just before: latest `20261210192956`, `program_routine_variants` 0 rows, `profiles.equipment` absent, `profiles` RLS on/not forced, 19 profiles.
- **Verified after:** `profiles.equipment` is `text[]`, nullable, no default; all 19 profiles NULL (0 non-null); `profiles` table ACL, RLS (on, not forced) and policy count (3) identical to before; `program_routine_variants` still 0 rows; migration history shows the new version last. No grant or policy was changed; the new column inherits the table's existing grants (`anon`/`authenticated`/`service_role`, row access governed by the unchanged RLS).
- **Noticed, not done:** `anon` holds table-level SELECT/INSERT/UPDATE/DELETE on `public.profiles` (pre-existing, same before and after; RLS is the barrier). Worth a separate least-privilege review; not changed here (no permission changes authorized).
- Recovery not run. p5_3 and p5_4 not applied (p5_3 needs its own approval and security review; p5_4 remains held for the revised workouts). The Profile checklist flag stays off, so nothing writes `equipment` yet.

### (u) 2026-12-10 — p5_3 applied to production; p5_4 package (agent: Claude Code)

- Owner reconfirmed `mm_private` remains excluded from the exposed API schemas after p5_1 and p5_2. Codex's SQL security review (entry (e)) carried forward, not repeated.
- **Applied** via `apply_migration`: `20261210193455 phase_439h_p5_3_routine_read_policy`, body byte-identical to the approved file (sha256 `a7489f1f…1734`, verified). Preconditions re-read just before: latest `20261210193146`; variants table empty, RLS on/not forced, single policy, grants `authenticated:SELECT` only; `workout_templates` (4 policies) and `program_routines` (1 policy) exactly as reviewed; `workout_templates_select` md5 `8e0f8696…` (original text); helper definer/owner `postgres`/fixed search path/EXECUTE only for authenticated; `mm_private` ACL `{postgres=UC, authenticated=U}`, owner postgres, no anon USAGE.
- **Verified after:** `workout_templates_select` now equals the reviewed two-path text (own rows, existing entitled path, and the new variants path with the same published + purchase/membership entitlement), roles `{authenticated}`, command SELECT; the other three `workout_templates` policies, the `program_routines` policy and the variants policy unchanged; no new write policy; `workout_templates` and variants ACLs unchanged (variants: `authenticated:SELECT` only); variants still 0 rows; helper definition md5 unchanged; 68 published platform Routines unchanged; migration history shows the new version last. No customer change while the variants table is empty. Recovery not run. All flags off.
- **Profiles anon access (read-only inspection):** `profiles` RLS is on (not forced) with three policies, all `auth.uid() = id` (own-row SELECT, UPDATE, INSERT with-check), applied to PUBLIC. For `anon`, `auth.uid()` is NULL, so every comparison fails: no anonymous read, insert or update of any row, despite the table-level grants. **No vulnerability found.** The same holds for `workout_templates`, whose policies are `authenticated`-only. **Least-privilege cleanup (separate, not done, not authorized):** revoke the unneeded table-level `anon` grants (and `authenticated` DELETE where unused) on `profiles` and `workout_templates` as defense in depth, since "Automatically expose new tables" is ON.
- **p5_4 hold reconciled** (docs PR #202, awaiting CI/approval): programming approved by the owner 2026-12-07 at #182 `7350b1b`; payload `1b5bfc13…` and recovery `5e16c38b…` passed PostgreSQL 17.6 (run 48472983963). **Discrepancy found:** the p5_4 file on `main` is `1c2ebbb2…` (older, un-revised); the approved payload exists only on draft #182 (head `c934efc`, base is old main). Applying main's file would be wrong.
- **p5_4 approval package:** apply the file whose sha256 is `1b5bfc1325df176afe33e5b236da9adb464be95de9d81c2a04225050ff1e5b35` (123,700 bytes, taken byte-exact from #182 `c934efc`; identical blob at `7350b1b`); recovery `5e16c38b7a4e1f8b85a022167a179ee3f65247c21294c80f3871a3dc4c6d8dc4` staged, not run. Inserts only: 13 PRIVATE home Routines plus 13 variant rows for Muscle Gain; the 16 gym `program_routines` rows and their Routines are fingerprinted before and after and any difference aborts; nothing published or activated. Live read-only preconditions already seen: latest `20261210193455`, variants 0 rows, program `muscle_gain` present, 16 gym Routines all by the platform author, all 51 referenced exercises exist and are active. To re-read immediately before apply: the same plus the post-p5_3 policy text, effective grants, and that no home Routine/variant row exists (FRESH). Post-apply: 13+13 rows, all new Routines `private` platform-authored, gym fingerprints unchanged, variants invisible to customer roles while private, history entry.
- No other migrations, merges or activation. Next: Effi decides p5_4 (and whether #182's payload file should be brought onto main first so the repo and production agree).

### (v) 2026-12-10 — p5_4 approved but NOT applied: transfer blocker (agent: Claude Code)

- Owner approved p5_4 (#182 file, sha256 `1b5bfc13…5b35`). Local copy re-verified byte-exact (123,700 bytes, 246 lines). Preconditions re-read immediately before: latest `20261210193455`; variants 0 rows; `workout_templates_select` md5 `ac3036dc…` (the reviewed post-p5_3 text); 4 `workout_templates` policies; variants grants `authenticated:SELECT` only; helper md5 unchanged; 16 gym Muscle Gain Routines; 68 published platform Routines; 0 profiles with equipment. All hold.
- **Not applied.** `apply_migration` takes the SQL only as inline text, and this file is about 70,000 tokens. I cannot re-emit it in one call without either exceeding this turn's context or risking a silent transcription error. A typo inside the inserted Routine data would not be caught by the file's own guards (they compare against the payload itself), so I stopped rather than apply an unverifiable copy. Splitting the file would change the approved migration. Nothing was written to production.
- Options for Effi: (1) apply the exact file through the Supabase SQL editor or CLI from a #182 checkout, then I verify; (2) start a fresh session so the whole file fits in context for one `apply_migration` call, verified afterwards by a payload fingerprint; (3) authorize a verified chunked transport (a separate approval, since it changes how the approved SQL is delivered).

### (w) 2026-12-14 — security remediation PRs A–D opened (agent: Claude)

- Source: `MM_SECURITY_AUTH_AUDIT.md` (2026-12-14, main `bff8d9b`); owner approved D1–D4. Claude owns these four branches; no overlap with Adaptive Programs, nutrition or Design work (no open PR touches the same files).
- **#206** `fix/auth-email-verification-readiness` @ `8b3a142` — email-confirmation readiness, neutral sign-up, `signOut({scope:'others'})` after reset; owner-run SQL in `supabase/pending/security_legacy_*` (not applied).
- **#207** `fix/protect-paid-program-content` @ `1bcc2da` — paid guides served by `/api/program-guide` after server-side entitlement; `.vercelignore` stops deploying `docs/`, `benchmarks/`, tests.
- **#208** `fix/admin-mfa-aal2` @ `a4456bd` — Routine Studio requires aal2 (TOTP).
- **#209** `fix/auth-abuse-protection` @ `231253d` — stacked on #206: Turnstile-ready auth calls (site key empty = off), shared password policy, cross-tab sign-out.
- Local: `npm test` green apart from the 4 `ai-food-parse` tests that need `@anthropic-ai/sdk` (npm ci blocked in sandbox); gates exit 0; browser smoke A 19/19, B 20/20, C 11/11, D 13/13; SQL check 13/13.
- Nothing merged, deployed or configured. Next: owner config steps in `MM_SECURITY_REMEDIATION_REPORT.md` §8, then reviews.
