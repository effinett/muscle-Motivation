# Session handoff — 2026-12-06 (move to cloud execution)

Everything from this session is committed and pushed to GitHub. Nothing exists only on the local
machine (a superseded local stash was preserved on `archive/stash-swap-suitability-2026-12-06`, which is
not for merging). **No production migration, publication, activation or spending happened**, apart from
catalog release 2 (applied 2026-12-05 with approval). Adaptive Programs stay disabled; QA round 2 stays open.

## 1. Merged today

| PR | What |
|---|---|
| #167 | QA findings QA-01…QA-12 placed in the roadmap; critical path extended |
| #168 | QA-11 rest timer survives reloads (15-minute expiry) |
| #169 | QA-02 truthful Swap confirmation wording |
| #170 | Phase 4 package wording (catalog 177 live) |
| #171 | Phase 5 storage migrations, **prepared, not applied** (94/94 isolated checks) |
| #172 | All-Program requirements survey (preliminary) + Home Fat Loss requirements |

## 2. Open PRs and what each is waiting for

| PR | Branch | Status | Waiting for |
|---|---|---|---|
| #173 | `docs/phase4-owner-conditions` | CI green; Codex re-review requested on the latest head | Owner approval of **revision 4** (never over the selected length). Contains the engine change for ability gating at every level. Merge when approved and Codex is clean |
| #174 | `docs/gym-visual-worksheet` | CI green; Codex clean | Owner merge. IDs not yet matched (see §3) |
| #175 | `docs/phase5-approval-packages` | CI green; Codex re-review requested (stage-specific preconditions added after a Codex finding) | Owner merge. Then individual approval of p5_1, then p5_2; p5_3 after security review. **Note:** #175 and #173 both edit the 4.3.9H status line in `docs/ROADMAP.md`; whichever merges second needs main merged in and that line combined |
| #159, #149, #145, #144, #143, #131 | (older) | Untouched this session | Unchanged; not part of this work |

## 3. Unfinished work (not started or partially done) — resume in this order

1. **After revision 4 is approved (#173):** switch the default in `benchmarks/muscle-gain-home.js`
   (`generate()` → revision 4 behaviour), regenerate `docs/adaptive-programs-phase4-review.md` and the
   pending p5_4 (`node benchmarks/build-muscle-gain-home-phase5.js`), rerun `benchmarks/test-phase5-access.sh`,
   update fingerprints in `docs/adaptive-programs-phase5-storage.md` / `-approval.md`, then request p5_4's
   approval. p5_4 is **held** until then.
2. **Phase 5 applications** (each needs the owner's explicit approval): p5_1 → p5_2 (packages in
   `docs/adaptive-programs-phase5-approval.md`, stage preconditions §0a) → p5_3 after its security review.
3. **Gym Visual matching** (#174): **deferred** until Chrome is connected (owner, 2026-12-06). The vendor
   sheet (`Gym-Visual-EXERCISES-list`, link in the owner's 2026-12-06 message) can't be downloaded from
   the cloud shell, and the web reader only summarises it (~5,000 rows: ID, Name, Exercise type, BodyPart,
   Equipment, Gender, Target, Synergist), which is not reliable enough for verified matching. A first
   unverified read suggested candidates such as 0334 Dumbbell Lateral Raise, 0289 Dumbbell Bench Press,
   0313 Dumbbell Hammer Curl, 0025 Barbell Bench Press (male); **none is recorded as matched**. Owner
   requirements for the matches file: verified exact male-model matches only count as complete; record
   vendor title, ID, model, source and verification notes; distinguish exact / ambiguous / missing /
   unreviewed; deduplicate by vendor ID and by our exercise identity; keep approved mappings when release
   3 lands; keep audit candidates separate from the approved purchase quantity. Alternative: connect the
   Google Drive or Google Sheets connector so the sheet can be read directly.
4. **Comprehensive exercise catalog audit** (QA-09; procurement safeguard step 2): not started. Inputs:
   `docs/program-exercise-requirements-survey.md` (27 gaps), the seven candidates (band face pull, band
   glute kickback, bodyweight donkey kick, side-lying hip abduction, floor dumbbell fly, bodyweight
   single-leg RDL, bodyweight good morning) judged on movement quality, equipment, progression and
   redundancy; custom routines and Quick Sessions; genuine limits accepted.
5. **Shared movement-similarity model** (QA-02/QA-10), with the catalog audit: not started.
6. **Offline architecture audit** (QA-12) and **Training Experience Redesign audit and proposal**: not started.
7. **Separate review of the live gym Muscle Gain plans' 2-minute tolerance** (strict duration is now the
   standard for future Programs): scheduled, not started; no change until approved.
8. Noted, not done: Band Chest Press — the Program pages say no door anchor is needed (band behind the
   back) but `program-variants.js` requires one; reconcile before Home Fat Loss is written.

## 4. Local-only state that does not carry over

The isolated PostgreSQL test cluster (`/tmp/pgdry`, databases `d8` = exact 177-row exercise replica,
`p5test`) lived in this session's workspace and is gone in a new one. To rerun
`benchmarks/test-phase5-access.sh`, recreate a PostgreSQL 16+ cluster on `/tmp:5433` (user `postgres`)
and a database `d8` holding `public.exercises` with production's definition and all 177 rows, read-only
from production (the same way the catalog release 2 replica was built; see
`benchmarks/dry-run-catalog-release-2.sh` for the fingerprint check). Production runs PostgreSQL 17.6.
`npm run verify` locally fails only the four tests that need `@anthropic-ai/sdk` when packages can't be
installed; CI runs them.
