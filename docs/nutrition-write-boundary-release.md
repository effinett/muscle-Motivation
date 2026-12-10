# Nutrition write boundary — release readiness (draft, inactive)

**Status 2026-12-09.** Feature scope is frozen (owner). Nothing here is applied, merged, deployed or
activated. This document records the verification done before the package is presented for
approval, the exact staged release sequence, and which remaining items block release versus which
are optional later improvements. Design and decisions: `docs/nutrition-write-boundary-design.md`.

**Current verification state (single source; reconciled 2026-12-09):**

| Item | Value |
|---|---|
| Package code head under test (#192) | `f726411`; later commits on the branch change documentation only (check with `git diff --stat f726411 HEAD`) |
| Harness (#193) | `33c670e` |
| PG16 gate (`run.sh --pg16`) | exactly **38 SQL** (T/R/B/N/E/M/F) + **6 concurrency** (C0–C5) + **7 end-to-end** (I1–I7), and the persistence/RLS suite **16/16, 0 failed**, read from Node's recorded exit status and counts in either reporter format. All pass; a planted 15/16 suite failure fails the run in both formats. |
| CI `verify` | run 48464007143 on `f726411`: success (incl. `ai-food-parse`) |
| PG 17.6 | not run. Separate workflow: fixtures #4 `c32d909` (allowlists `f726411` + `33c670e`), pending independent review; not merged or dispatched |
| Independent reviews | §7 (SQL head), §7b (static), fixtures #4 follow-up (runner) — all findings fixed |


## 1. Provider-value authenticity (analysis only — no implementation without approval)

**The limitation.** For a provider pick (USDA / Open Food Facts) the browser sends the per-serving
values it displayed. The boundary re-checks the food's *identity* against quarantine and the values'
*plausibility* with the shared panel rule, but it does not prove the numbers are the provider's. A
modified or malicious client could store believable but wrong numbers labelled as USDA.

**Scope of harm.** Every row is scoped to the member who wrote it (`food_logs`, `foods` and
favorites are per user; the boundary filters every statement by the verified user id). A forged
value can only mislabel the forger's own data; it cannot reach another member, a shared catalog or
ranking. Future aggregate uses (Coach, analytics) must treat stored provider values as
member-supplied unless authenticated.

**Binding rule for every consumer (review 2026-12-09).** Stored USDA / Open Food Facts values are
**client-asserted provider values**, not authenticated provider data. The `source` and provider id
record *which* food the member picked, never that the numbers were proven to be that provider's.
Muscle AI / the Coach (roadmap 4.4 onward), analytics and any cross-member feature must not describe,
rank or reason about them as verified provider data, and must not pool them across members as a
reference dataset. Option A below is the only path to provable values and is **not authorized**.

**Checks actually applied to a provider pick.** Always: identity (closed source object, valid FDC id
/ GTIN), quarantine, bounded numbers, and the weight-free panel rules on the per-serving values
(no negative values, no energy without macros, energy consistent with the macros). Only when the
serving weight is known: the per-100 g limits (`panelSane`) and the energy rule at per-100 g. A
provider log stored with `grams` NULL therefore passed the weight-free checks only; consumers must
not treat it as fully validated. The USDA / Open Food Facts badges denote the source of the pick,
never a validation result (§2).

**Options compared (no new external request per save in any of A–C):**

| Option | How | Performance | Costs / risks |
|---|---|---|---|
| **A. Signed provider snapshots** (recommended if pursued) | Search/barcode/detail routes attach an HMAC over the canonical provider record they already return (id, per-100 g nutrients incl. `nutrientsV2`, serving/portion grams, data type, issued-at). The boundary verifies the signature and recomputes per-serving values with the shared core. | Microseconds; no network, no table | New server secret (env var = approval) with rotation; larger stored payloads; old snapshots unsigned (accept as "unverified" or legacy); portions must be signed too; signature expiry policy when providers update. |
| **B. Durable server-side provider cache** | Routes upsert each returned provider record into a service-role table; the boundary looks it up by FDC id / GTIN and recomputes. | One indexed read per save | New table + migration, storage growth, cache misses (reject, or fall back to an external fetch), OFF records change over time, retention policy. |
| **C. Existing warm in-memory pool cache** | — | — | Not usable: per-instance, short-lived, not shared between functions. |
| **D. Re-fetch on every save** | — | Adds latency and an external dependency to every save | Rejected (owner): slower app, more failures. |
| **E. Current: identity + plausibility, labelled** | As built | None | Residual risk above; acceptable for release because harm is self-scoped. |

**Recommendation.** Not a release blocker. Release with E; if provenance must be provable (for
example before Coach uses provider values across members), pursue A as a separate, approved change.

## 2. Personal values are never represented as provider nutrition — verification

Every path that shows a provider mark or reuses provider identity was traced:

| Path | Result | Proof |
|---|---|---|
| Edit of a provider log with changed values (boundary) | Log keeps provenance, `values_modified = true`; provider definition never changed | SQL B8/B10/B12, I3; core tests |
| "Save as my own food" | Separate manual food; provider name refused | B10, client "duplicates"/"database food name" tests |
| Daily log row | No provider badge exists in the row model; edited rows show "Your values" | `buildLogDisplay` has no badge; client "labels" test |
| Recents / Your foods | Edited entry becomes the member's own food (own key, no provider id/payload, "Your version") | client "recents" test |
| Saved meals and Copy Yesterday (same snapshot path) | Edited items replay as the member's values, no provider payload | client "saved meals" test |
| Favorite starred from an edited provider entry | Saved as a custom food | client "favorites" test |
| Community food reopened without payload, values changed | **Found and fixed:** previously saved as OFF data (also in today's app); now the member's own food (flag) | client "community food reopened" test |
| Provider pick card | Values are read-only provider values; not editable before adding | `nuSetMode` hides macro inputs |
| AI Quick Log | Provider data only; never a personal version | client "labels" test |
| Source replacement with a fresh pick | New provider values, `values_modified = false` (correct) | E1, I7 |

Pre-existing, unchanged with the flag off: today's app has no `values_modified` marker; legacy edits
are indistinguishable until the boundary is active. History is never reinterpreted (NULL = unknown).

## 3. User flows and mobile design — verification

Rendered with the real `nutrition.html` stylesheet and scripts at 390 px (screenshots in
`docs/nutrition-write-boundary-ux/`):

1. Edit, values unchanged — no extra UI.
2. Values changed — one quiet line ("Your changes apply to this entry only. The original USDA food
   stays unchanged.") and an unticked "Also save as my own food"; 44 px target; existing card, label
   and button styles.
3. Ticked — name prefilled "‹name› (my version)", standard input.
4. Existing own food of that name — inline note; one more tap updates it (no dialog).
5. Database food's name — inline note asking for another name; nothing saved.

**Found and fixed:** the name input was unstyled. Real-device checks (iOS Safari, Android Chrome,
installed PWA, keyboard overlap, screen readers) are part of the customer-experience release gate
below; the harness is not a substitute.

## 4. Compatibility, history, conflicts, rollback — confirmation

| Property | Confirmed by |
|---|---|
| Flag off: no behaviour change for any member; new columns never requested | inventory + client tests; `nuFetchLogs`/recents/snapshot select lists gated |
| Legacy apps keep working until R3 | nutrition suite 16/16 on migrated schema pre-R3; M1 |
| v1 API shapes unchanged (`nutrients`); `nutrientsV2` additive | nutrients-v2, usda-search, off-search, usda-barcode tests |
| History preserved: no backfill, no value rewrites, NULL ≠ 0, old zeros not reinterpreted | T1, B2, nutrients-v2 |
| Conflicts: stale log/food revision refused with no write; first commit wins; idempotent inserts, including concurrent retries | B3–B5, C1–C5, N2, N7, I4 |
| Atomic rollback on any failure | B9/B9c, N7 |
| Rollback scripts restore prior state exactly; order enforced | R1–R3, F3, F4 |

## 5. Staged release sequence (each stage needs its own explicit approval)

| # | Stage | Prerequisites | Action | Verification | Recovery |
|---|---|---|---|---|---|
| 0 | Review | Codex review of #192/#193; owner review | — | Findings resolved; CI `verify` green on the exact head (manual `workflow_dispatch` run of the required workflow — §6) | — |
| 1 | Disposable validation on PostgreSQL 17.6 | Fixtures #4 independently reviewed, merged and dispatched with owner approval (kept separate from #2's Adaptive Programs pin) | `validate-nutrition-boundary.yml`: `benchmarks/nutrition-edit-revision/run.sh` (no `--pg16`) on the allowlisted #192 and #193 heads | The runner's own gate: exactly **38 SQL checks** (T, R, B, N, E, M, F incl. M2 monitor-failure and F5 rollback order), **6 concurrency checks** (C0–C5) and **7 end-to-end checks** (I1–I7), all PASS, plus the suite at exactly 16/16 with 0 failed (recorded exit 0). Any other result fails the stage. | n/a (disposable) |
| 2 | Merge code to `main` (flags off) | Stage 1 green | Merge #189 → #192 stack (+#193) | CI green; production unchanged (flags off, columns not requested) | Revert merge |
| 3 | Migration 1 — `nutrition_food_logs_edit_revision.sql` | Stage 2; backup/PITR confirmed | `apply_migration` | Column + trigger exist; sample legacy edit advances revision; app unchanged | `..._recovery.sql` |
| 4 | Migration 2 — `nutrition_write_boundary_v1.sql` | Stage 3 | `apply_migration` | Functions exist, EXECUTE only service_role, no client grants; `values_modified` NULL on all rows | `nutrition_write_boundary_v1_recovery.sql` (before migration-1 recovery) |
| 5 | Test account | Stages 3–4 | Set `NUTRITION_WRITE_BOUNDARY=on` (env var approval) and enable the client flag for the test account only | Scripted edit / insert / conflict / save-as / v2 / labels on the test account; no errors in logs | Unset flags |
| 6 | Customer-experience gate | Stage 5 | Real-device run of every flow | Sign-off | Unset flags |
| 7 | Everyone | Stage 6 | Client flag on for all | Error rate, conflict rate, save latency | Flag off |
| 8 | R2 monitor — `nutrition_legacy_write_monitor.sql` | Stage 7 | `apply_migration` | `nutrition_legacy_monitor_health` all true; **opening canary**: one direct client insert on the test account (old-client path, authenticated JWT) raises today's `food_logs:INSERT` count by exactly 1, then the canary row is deleted | Monitor recovery |
| 9 | R3 enforcement — `nutrition_write_boundary_enforce.sql` (permission change) | **R2 gate:** (a) health view all true and `nutrition_legacy_monitor_failures` empty for the whole window, with no `nutrition_legacy_monitor_failed` warnings in the database logs; (b) legacy counts zero on every full day of an agreed window, bracketed by the opening canary and a **closing canary** that is counted on the last day (proves the monitor was alive at both ends); (c) inventory test green on the deployed commit | `apply_migration` | Legacy write refused with refresh message; boundary saves pass | Enforcement recovery (restores grants exactly) |

Recovery order is the reverse of application. Migration-1 recovery refuses while migration 2 is
applied. Disabling a flag does not undo data.

## 6. Remaining items

**Release blockers (must be done before stage 7):**
- Independent review of the final SQL head resolved (section 7).
- PostgreSQL 17.6 validation (stage 1) — workflow drafted as fixtures #4 (`c32d909`); blocked on its independent review and the owner's approval to merge and dispatch.
- Codex review of the complete package.
- ~~CI `verify` on the exact head~~ **Done 2026-12-09:** the stack's PRs target other draft branches, so pull-request CI never ran on them. The required "Continuous Evaluation" workflow was run manually (`workflow_dispatch`, run 48461994148) on the #192 head `65e329a`, which already contains the current `main` (0 commits behind): all steps green, including `ai-food-parse` (not runnable in the local sandbox). No PR or merge was needed. Latest: run 48464007143 on `f726411` — success. It must be re-run on whatever head is finally approved.
- Real-device customer-experience testing (stage 6).

**Optional future improvements (not blockers; each needs approval):**
- Provider-value authenticity via signed snapshots (option A).
- A product decision on whether reused personal versions should also keep a provider reference in new logs.
- Daily fiber/sugar totals UI (the shared totals and indicator rule exist; no surface asked for it yet).
- Re-labelling legacy edits made before activation (not possible without provenance; left unknown by design).

## 7. Independent review of the final SQL head

### 7b. Second independent static review (ChatGPT, #192 @ `7d232ba`, 2026-12-09)

| # | Finding | Verdict | Disposition | Evidence |
|---|---|---|---|---|
| 1 | R2 monitor suppresses errors, so zero may mean "monitor failed" | Confirmed (`EXCEPTION WHEN others THEN NULL`) | Fixed: failures are recorded by error code in `nutrition_legacy_monitor_failures` and raised as WARNINGs; `nutrition_legacy_monitor_health` view; R2 gate in §5 now needs health, zero failures and two counted canaries | M2 (injected fault: save succeeds, failure recorded, health false), F4 (rollback removes all) |
| 2 | Inventory relies on limited regex over top-level files | Confirmed, and wider: SQL functions were unchecked, and a DEFINER writer would pass R3's `current_user` check | Fixed: recursive scan of every shipped file (pages, service worker, `/api`, scripts), any quote style and chained writes, dynamic `.from()`/REST paths must be proven, REST food access only as the boundary's GET, no client `.rpc`, no migration function writes a food table, no service-worker replay; 13 negative controls | `nutrition-boundary-inventory.test.js` (8 tests) |
| 3 | Plausibility skipped when serving weight unknown | Confirmed | Fixed: weight-free rules now run on per-serving values; `grams` NULL documented as "weight-free checks only"; badges are source labels, never validation claims | core test "unknown serving weight" |
| 4 | Provider values are client-asserted | Confirmed (already documented as residual risk) | Binding consumer rule added to §1 and `docs/architecture.md`; signed snapshots stay optional and unauthorized | — |
| 5 | Release doc counts outdated | Confirmed (35 SQL / 4 concurrency) | §5 stage 1 now requires exactly 38 SQL + 6 concurrency + 7 end-to-end; harness README and §4 reconciled | `run.sh` gates on the exact counts |
| 6 | No CI verification | Confirmed (stacked bases; CI runs only on PRs to `main`) | Required workflow run manually on the exact head; nothing merged (§6) | Run 48461994148 @ `65e329a`: success |

Reviewer: an independent agent given only the frozen head `a0da384`, with no access to the implementation
discussion. Result: 1 blocker, 3 important, 4 minor, 3 notes. All material findings are fixed and tested;
authorization, the service-role-only boundary and enforcement were confirmed sound.

| # | Severity | Finding | Disposition | Test |
|---|---|---|---|---|
| 1 | Blocker | R2 monitor never counted: inside a DEFINER function `current_user` is the owner. Its test passed vacuously (NULL `<>`). | Fixed — reads `current_setting('role', true)`. Every nullable test comparison now uses `IS DISTINCT FROM`. | M1 (fails on an empty table) |
| 2 | Important | USDA refresh renamed the reusable food; a clash with another food's name made every retry fail. | Fixed — refresh never renames. | N8 |
| 3 | Important | Rolling back v1 while R3 is live would block every save. | Fixed — v1 recovery refuses while R3 exists; R3 refuses to apply without v1. | F5, C0 |
| 4 | Important | Personal values (`values_modified`) could be stored under a provider source. | Fixed — rejected on provider replacement edits and on every insert; inserts store NULL (manual) or false (provider). | E4, N6 |
| 5 | Minor | Another member's log id gave a retryable error, so clients looped. | Fixed — `invalid_input` field `log_id`, nothing revealed. | N7 |
| 6 | Minor | Two concurrent retries of one new entry: second got a conflict. | Fixed — transaction advisory lock on the id; second answers `already_saved`. | C5 |
| 7 | Minor | Monitor table granted service_role more than SELECT. | Fixed — SELECT only. | M1 |
| 8 | Minor | `serving_amount` 0 accepted; control characters passed to the database. | Fixed in SQL and core. | N6, core test |
| 9 | Note | F3 compared grants loosely. | Fixed — full `relacl` compared before/after. | F3 |
| 10 | Note | Deadlock possible between edit and insert touching the same reusable food. | Accepted — Postgres aborts one with 40P01; the route maps it to a retryable 503 and the retry succeeds. No data risk. | — |
| 11 | Note | Provider values are client-asserted; plausibility checks are skipped when grams are unknown. | Accepted, documented in §1 (authenticity options) and §6 as optional hardening. | — |

Re-verification after these fixes (PostgreSQL 16.15, non-root; counts at that time, superseded by the current state at the top): 37 SQL checks + C0–C5 concurrency + I1–I7
end-to-end, all pass; 123/124 Node test files pass (`ai-food-parse` skipped: `@anthropic-ai/sdk` not
installable here — CI installs it); nutrition eval exit 0; food benchmark 100%; exercise 241/241.
PostgreSQL 17.6 and CI `verify` remain open blockers (§6).

### 7c. Codex integration review (2026-12-10): two browser-state bugs, fixed

Both were demonstrated with focused Node checks and missed by the PostgreSQL suites (they are client state, not SQL). No SQL, migration or DB-facing contract changed, so the PostgreSQL 17.6 result above stands.

| # | Bug | Fix | Test |
|---|---|---|---|
| 1 | One pending insert id was shared by every save until one succeeded, so a *different* entry could reuse a committed-but-unconfirmed entry's id and be reported saved without being written. (Superseded by 7d; the interim payload-keyed registry still collapsed identical entries and re-read revisions on retry.) | See 7d. | `nutrition-boundary-client.test.js` |
| 2 | Saved Meals and Copy Yesterday snapshots read optional extras separately. When that read failed, the log's already-known `values_modified` marker was discarded, so an edited USDA/OFF entry replayed under provider identity with the member's changed values. | The row's own marker is the fallback. Unknown history (null/undefined) stays unknown; known false/true is preserved. | `nutrition-boundary-client.test.js` (read error, thrown error, success parity) |

### 7d. Retry safety (Codex review, 2026-12-10): one id per logical add intent and per batch position

Three retry scenarios were still wrong after 7c. Client-only change (`nutrition.js`, plus the Copy Yesterday loop in `nutrition.html`); no SQL, migration, route or harness contract changed, so the PostgreSQL 17.6 evidence is carried forward. The server already answers `already_saved` by user+id *before* any revision check, which is what makes replaying the original request safe.

| Scenario | Cause | Fix |
|---|---|---|
| (a) A manual write commits, its response is lost, and the retry conflicts or duplicates | The commit advanced the reusable food's `food_revision`; the retry re-read the new revision and built a different request. | The first send of an add stores its id **and the exact request** (`nu_boundaryIntents`). A retry re-sends that request unchanged, so the server dedupes by id regardless of the moved revision. |
| (b) Simultaneous independent entries with identical payloads collapse | Identity was keyed by payload, so identical entries shared one id. | Identity is a per-add **intent key**, not the payload. `nuSave` takes the modal's intent when it starts (a concurrent save mints its own) and returns it only if the save failed; a saved add spends it, so a deliberately identical next entry is a new add. Callers without an intent get a one-off key. |
| (c) A partly finished Saved Meals / Copy Yesterday / AI Quick Log batch duplicates finished items on retry | Loops restarted from item 0 with fresh ids. The interim batch cache could also evict an active batch's own positions or rebuild its requests after an optional read failed. | Each unfinished operation in the open page owns an immutable snapshot and independent per-position progress. Copy Yesterday snapshots every meal before the first write. Retries skip completed positions and replay uncertain requests unchanged. Completion releases the snapshot, so another identical add is intentional. |

Rules that keep intentional identical entries distinct from retries: an intent is spent on success; two batch positions are two intents even with identical foods; a changed entry (fingerprint mismatch) is a new intent; definite refusals (`conflict`, `name_reserved`, `not_found`, `invalid_input`, `invalid_stored_servings`, `quarantined`, `implausible`, `refresh_required`) stored nothing, so they drop the record and the next attempt re-reads; network errors, unreadable replies and `unavailable` keep it. Records expire after 30 minutes and the table is capped at 200. Accepted limit: re-adding the identical batch within 30 minutes of an *unfinished* one resumes it rather than adding again — the safe direction.

Tests (`nutrition-boundary-client.test.js`, 29): scenarios (a), (b) (including concurrent `nuSave`), (c) for Saved Meals, AI Quick Log and Copy Yesterday, intentional identical entries, and refusal-versus-ambiguous handling; negative controls prove a retry that loses its original identity duplicates and a batch without memory re-sends finished items. Regression coverage includes optional read failure during a Copy Yesterday retry and a Saved Meal larger and older than the single-entry cache limits.
