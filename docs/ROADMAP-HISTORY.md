# Muscle Motivation — Roadmap Phase History

Append-only closure record for the canonical roadmap (`docs/ROADMAP.md`).

**Rules:**

- **Append-only.** Earlier rows are not rewritten. Never rewrite history to make it look cleaner.
- One record per **closed phase**, added at closure time (see `docs/ROADMAP.md` §12.5).
- **Never written automatically by CI.**
- Record only what repository evidence supports. Where a detail cannot be reconstructed from the
  repository or git history, write **`historical detail not reconstructed`** rather than guessing.

**Fields:** date · phase · status · merge SHA · major shipped scope · deferred-out scope ·
exit-criterion result.

> This file was initialized on 2026-08-14 during canonical-roadmap adoption. The phases below closed
> **before** the roadmap-governance process existed, so their records are reconstructed from git history
> and committed documentation. Their exit-criterion fields are marked accordingly — they were not
> evaluated against a written exit criterion at the time.

---

## 4.2 — Core Feature Reliability

| Field | Value |
|---|---|
| **Closed** | 2026-08-03 |
| **Status** | COMPLETE |
| **Closing SHA** | `c34f8d962021f5a23e63df032a39370869e75de5` — *feat(eval): Phase 4.2.11 — continuous-evaluation CI, direction-aware gate & governance* (merged `7a1c17b7748ebb869e1517b622cba7c674e2017a`, PR #1) |
| **Span** | 2026-07-13 (`299b74a`, Phase 4.2.1 design checkpoint) → 2026-08-03 |

**Major shipped scope**

- **Nutrition track.** Shared food-resolution core (`food-core.js`); candidate reranking
  (`food-ranking.js`, 4.2.2, `b6ead17`); confidence and clarification; correction memory
  (`food-memory.js`, 4.2.4); vague portion intelligence (`food-portion.js`, 4.2.5); meal-level reasoning
  (`food-meal.js`, 4.2.6); food-core hardening with tiered identity/intent/quality ranking signals (4.2.7);
  shared presentation core (`food-display.js`, 4.2.8, `47b9736`); the nutrition evaluation suite
  (4.2.9, `f0ccb42`); confidence and ambiguity hardening (4.2.10a–d, `3313349` → `d8ffeba`);
  continuous-evaluation CI with a direction-aware gate and baseline governance (4.2.11, `c34f8d9`).
- **Exercise track.** Shared exercise-intelligence foundation (`exercise-core.js`, 4.2.1E, `32abb43`);
  picker integration via shared search (4.2.1F, `1d91276`); canonical catalog expansion to 141 rows
  (4.2.1G, `921e8c8`); custom-exercise lifecycle (`exercise-custom.js`, 4.2.1H); discovery filters
  (`exercise-filters.js`, 4.2.1I); logging reliability (`exercise-log.js`, 4.2.1J); canonical/custom PR and
  logged identity (4.2.1K, `061d4e7`); picker filter mobile UX (4.2.1L, `d5f6484`).

**Deferred out of this phase**

- Exercise detail surface, exercise media, exercise favorites/recents, and the rule-based substitution
  engine — planned under later historical exercise phases, never built. Carried forward to
  **4.3.6H / 4.3.6I / 4.3.6J** and **5.1.6 / 5.1.7**.
- Legacy pre-4.2.1K custom `workout_exercises` rows remain name-keyed; the backfill deliberately did not
  guess ambiguous rows. See `docs/ROADMAP.md` §10.1.
- Nutrition open loops: portion-correction persistence and gram-edit capture; meal-context confidence
  gating (shipped default-off); word-order ranking sensitivity; yogurt fat-basis presentation ordering.
  Carried forward to **5.4.12–5.4.14**.
- Branch protection requiring the `verify` check — recorded as deferred in `.github/workflows/ci.yml`.
  Deferred at the time; **subsequently configured on 2026-08-14** — see "Completed repository actions"
  below.

**Exit criterion** — no written exit criterion existed at the time. Evidence of completion: the
`npm run verify` gate is green in CI, and the committed evaluation baseline records 288 cases at 100%
scored pass rate with a 0% false-confidence rate (`nutrition-evaluation/BASELINE.md`,
`nutrition-evaluation/HISTORY.md`).

---

## 4.3.1 — PWA Install Foundation

| Field | Value |
|---|---|
| **Closed** | 2026-08-03 |
| **Status** | COMPLETE |
| **Merge SHA** | `c04e64c9f73b69050659c3f1dad4676d133e66e3` (PR #2), implementation `1d6248a9b35fb18afeab41f0799f54593a9a263d` |
| **Follow-up** | `b8285a84f77290fbcbd4937a6400b8537ef552b1` (PR #3) — `848b3e6` iPhone PWA rest-timer / safe-area fix |

**Major shipped scope** — `manifest.webmanifest`; the generated icon set including maskable variants and
`apple-touch-icon`; root `favicon.ico`; a dependency-free icon generator; per-page head metadata on every
root HTML page except `calculator.html`; manifest content-type headers; static validation tests. Design
record: `docs/pwa-foundation.md`.

**Deferred out of this phase** — Android install validation (carried to **4.3.5K**). Deliberately shipped
with no service worker, no Cache Storage, no offline behavior, no background sync, no push, and no
install-prompt UI.

**Exit criterion** — no written exit criterion at the time. The app became installable with stable
manifest identity and no caching surface.

---

## 4.3.2 — Service Worker & Update Safety

| Field | Value |
|---|---|
| **Closed** | 2026-08-06 |
| **Status** | COMPLETE |
| **Merge SHA** | `a9d93ef2831f8e891b16cf1eaa6e6d140e2ab6f5` (PR #4) |
| **Span** | `49c4350434be06564346dfd1524f2650573489b6` (2026-08-03, cache-policy core) → `c8f56e5da5e6d6037ffb9319281665b73017c90a` (2026-08-04, controlled updates) |

**Major shipped scope** — `sw-policy.js` as the single source of truth for the frozen static allowlist,
`mm-static-vN` cache naming, and default-deny request eligibility; `sw.js` + `sw-runtime.js` worker runtime
that fails safe by attaching no listeners if policy load fails; registration, update detection, and a
user-controlled refresh flow with an explicit **Update now / Later** banner; bottom-control clearance
measurement; a session reload-loop guard; `updateViaCache: 'none'` plus script revalidation headers.

Privacy boundary held throughout: HTML navigations, `/api/*`, Supabase auth/session state, and any
authorization-bearing request are never cached or intercepted. `skipWaiting()` only ever runs from an
explicit user action.

**Deferred out of this phase**

- Shared app-wide dirty-state / unsaved-work registry — carried forward to **4.3.5G**.
- Canonical production hostname confirmation (apex vs `www`) for the registration guard — carried forward
  to **4.3.5H**.

**Exit criterion** — no written exit criterion at the time. Safe update lifecycle with versioned caches and
an intact privacy boundary.

---

## 4.3.3 — Install Onboarding & Update UX

| Field | Value |
|---|---|
| **Closed** | 2026-08-09 |
| **Status** | CLOSED |
| **Merge SHA** | `b20ff3a6b5149816ed2e2537d5e00f979e411b72` (PR #5); cache-version validation follow-up `e0f52c865045ebb7767f1d85632b71e84198eecf` (PR #6, `8e4214b`) |
| **Span** | `67e72b8a7c2e3a5c2f1e4d7407ddc7791e987a5a` (2026-08-07) → 2026-08-09 |

**Major shipped scope** — shared install-eligibility core (`pwa-install.js`); install onboarding UI
(`pwa-install-ui.js`); install lifecycle and value-signal wiring (`pwa-install-register.js`); service-worker
update-UX hardening (`05b06ef`) including corrected update-banner `aria-busy` semantics; workout-completion
signal validation and bootstrap guarding.

**Production validation** — completed, including desktop and installed-iPhone update behavior. All
verification and privacy guarantees from this phase are preserved.

**Deferred out of this phase** — Android install validation remained open; carried to **4.3.5K**.

**Exit criterion** — no written exit criterion at the time. Real-device production validation of the
install and update flows was completed before closure.

---

## 4.3.4 — Dashboard 2.0 & App Navigation

| Field | Value |
|---|---|
| **Closed** | 2026-08-12 |
| **Status** | CLOSED |
| **Merge SHA** | `eb506d38de3da06dded5cd64b46fea4c76c554d9` (PR #8) |

**Major shipped scope** — premium mobile-first Home with a consolidated header and reduced clutter;
Today's Plan as Home's primary action; weekly training progress from real workout history; Calories +
Protein nutrition snapshot; deterministic Coach Insight (the precursor to the AI Coach); progress snapshot
with weight and trend; **Home / Train / Nutrition / Progress** bottom navigation via a data-driven route
registry (`app-nav.js`); the app-shell CSS layer (`app-shell.css`) with one bottom-clearance strategy plus
skip link, visually-hidden helper, focus-visible ring, and a reduced-motion block; shared program/session
state (`program-state.js`) and dashboard model (`dashboard-model.js`); theme-token foundation; modular
dashboard architecture.

**Integration contracts established** (later phases must preserve these): the rendered nav carries
`data-mm-sw-bottom-control`, which the 4.3.2/4.3.3 update banner and install sheet already query;
`--mm-nav-base-height` / `--mm-bottom-clearance` are the one bottom-clearance strategy. A **Coach**
destination is reserved in the registry with `available: false` and renders nothing until 4.4 ships.

**Deferred out of this phase**

- Dashboard customization and module reordering — **4.9.1 / 4.9.2**.
- Optional Carbs/Fat on Home — **4.9.3**; Calories + Protein remains the default.
- Nutrition zero-state currently replaces the module with "Nothing logged yet today" instead of showing
  empty progress tracks — carried to **4.3.5A**.

**Exit criterion** — no written exit criterion at the time. The current app-shell architecture was
established and is the foundation 4.3.5 hardens.

---

# Completed repository actions

Repository-level obligations rather than product phases. Closed entries stay here.

## Branch protection — `verify` required on `main` · **CONFIGURED 2026-08-14**

**Required by** `docs/ROADMAP.md` §2.2 (Engineering Invariants). Precedes 4.3.5 implementation; it was
deliberately not left as a paid-launch item.

**Configured on:** 2026-08-14
**Branch:** `main`
**Configured by:** Effi (repository owner), manually in the GitHub web UI

**Settings reported as enabled:**

- Require a pull request before merging
- Require status checks to pass before merging
- Require branches to be up to date before merging
- Required status check: **`verify`** (workflow *Continuous Evaluation*, `.github/workflows/ci.yml`)

**Evidence — read this distinction carefully:**

| Fact | How it is known |
|---|---|
| `main` is protected | **Tool-verified.** The GitHub branches API returns `"protected": true` for `main` (read 2026-08-14 at `aec3acc`). |
| The four specific settings above | **Owner-confirmed, not tool-read-back.** |

The available GitHub tooling exposes no branch-protection or ruleset endpoint, so the individual
settings could not be read back programmatically from this environment (no `gh`/`hub` CLI, no
protection API in the toolset, no API token for a direct REST call — git authenticates over SSH,
which cannot sign REST settings requests). The `protected: true` flag confirms a rule **exists**; it
does not enumerate what the rule contains. The settings list above is recorded on the owner's
confirmation.

**If the configuration is ever revised**, append a new dated entry rather than editing this one.

---

# Roadmap decisions

Decisions that change roadmap scope or targets without closing a phase.

## 2026-08-14 — Phase 4.3.5F navigation-performance target defined

**Decision:** 4.3.5F now carries an explicit requirement, a measured starting point, and provisional
numeric targets (`docs/ROADMAP.md` → 4.3.5F). Recorded so "effectively instantaneous" has a concrete
boundary and cannot drift into an unapproved architecture change.

**Static audit taken before any implementation** (unminified source as served; no build step):

- Every destination reloads **133 KB** of shared same-origin JS + **35 KB** of `app-shell.css` and
  re-fetches **two cross-origin CDN scripts** (lucide via unpkg, supabase-js via jsdelivr) with **no
  `preconnect`**.
- Per-destination totals: Home ~289 KB · Train ~463 KB · **Nutrition ~634 KB** · Progress ~226 KB.
- The service worker's `STATIC_ALLOWLIST` is frozen to five icon paths, so **no HTML/CSS/JS is
  cache-eligible today**; the two CDN scripts are cross-origin and cannot enter a same-origin
  allowlist without a separate approved policy change.
- The only resource hints in the app are two font `preconnect`s — no route prefetch, no CDN or
  Supabase `preconnect`.

**Targets set:** tap acknowledged ≤ 100 ms (hard) · warm repeat navigation ≤ 600 ms p75 · first
navigation ≤ 1200 ms p75 · zero white flashes · zero duplicate shared-bootstrap initialization.
Measured on a mid-tier Android device, judged on Nutrition as the worst case.

**Explicitly recorded guard:** the two latency numbers are engineering targets, not contractual
thresholds. If the device baseline shows either is unreachable inside the current multi-page
architecture, **the target is revised — the architecture is not escalated.** SPA conversion, a
navigation rewrite, a route-system replacement, and an app-shell rebuild all remain outside 4.3.5 and
require separate explicit approval.

No implementation was performed; 4.3.5 has not started.

---

## 2026-08-20 — Phase 4.8 workout-editing capabilities recorded

**Decision:** two owner-approved capabilities that previously existed only outside the roadmap are now
written into the canonical roadmap as **4.8.11 — Active workout editing foundation** and **4.8.12 —
Exercise reordering** (`docs/ROADMAP.md` → Phase 4.8, "Workout editing"), and added to §11 Protected
Future Commitments.

**Scope recorded:**

- **4.8.11** — rename a workout while it is in progress; the rename persists to the session and into
  history and survives app/PWA restart; it must **never** silently rename the source template, routine,
  or program; the architecture distinguishes session-instance name from source-template name with no
  hidden coupling.
- **4.8.12** — hold/long-press-and-drag exercise reordering in both builders and active workouts, as
  **one shared reusable pattern**; edge auto-scroll, stable drop targets, no conflict with ordinary
  vertical scrolling, persistent order, canonical exercise identity unchanged; a non-drag Move Up /
  Move Down alternative is binding, not optional.

**Internal sequencing recorded as binding:** 4.8.11 before 4.8.12 — reorder is a drag interaction on top
of session-editing semantics, and building it on unstable session identity would produce a second
workout system.

**Numbering note (why 4.8, not 4.7).** The approval named "Phase 4.7 — Training Engine 2.0". In the
canonical roadmap **4.7 is AI Coach Action Tools** and **4.8 is Training Engine 2.0**, so the name and
the number pointed at different phases. Effi resolved this on 2026-08-20 in favour of the **name**: the
capabilities were placed in **Phase 4.8 — Training Engine 2.0**. **No phase was renumbered or
reordered**; 4.7 is untouched and the post-launch order `4.6 → 4.7 → 4.8 → 4.9 → 5.0 → 5.1` is unchanged.

**Dependency recorded:** §9.5 now names 4.8.12 as the owner of the shared reorder pattern and points at
5.0.1 (swipe framework), 5.0.3 (gesture-conflict prevention), and 5.0.4 (accessible alternatives) so two
competing drag systems are not built.

This is a roadmap planning update, not implementation completion. No production code, schema, migration,
test, or performance target was changed. Phase 4.3.5 remains open and its 4.3.5F targets are unchanged;
4.8 has not started.

---

## 2026-08-20 — Phase 4.3.5 stays open; 4.3.6 permitted to begin in parallel

**Decision (owner-approved, Effi):** Phase 4.3.5 — Mobile UX & App-Shell Hardening **remains OPEN and is
NOT closed**, pending its required instrumented Android navigation-performance validation. That
external-only validation dependency **does not block Phase 4.3.6 implementation from beginning.**

**Reason:** the sole remaining 4.3.5 item is **4.3.5F instrumented Android measurement**, and the owner has
**no current access to a physical Android device**. The blocker is external hardware access, not
unfinished implementation work.

**Accepted state at the time of this decision:** the 4.3.5 implementation is merged, verified, deployed,
and accepted — including the exercise picker/input fixes, the quick-workout auto-scroll fix, the final
picker drag-preview interaction, the workout-date integrity fix, the authenticated-menu cleanup, and the
shared Back-control polish. Real-device UX validation is complete on **iPhone Safari** and the **installed
iPhone PWA**, with qualitative **Android Chrome** and **Android installed-PWA** observation. No noticeable
full-page white flashes were observed. CI, local verification, and production state are green.

**What this decision explicitly does NOT do:**

- It does **not** mark 4.3.5 complete, and 4.3.6 starting is **not** evidence that 4.3.5 closed.
- It does **not** record 4.3.5F as passed, waived, or optional. The measurement obligation stays binding.
- It does **not** weaken, revise, or delete any performance target. Tap acknowledgement ≤ 100 ms · warm
  repeat navigation p75 ≤ 600 ms · first navigation p75 ≤ 1200 ms · zero full-page white flashes · zero
  avoidable duplicate shared-bootstrap fetch/init all stand exactly as defined on 2026-08-14.
- Qualitative Android UX observation is **not** accepted as the instrumented p75 measurement.
- It does **not** make 4.3.5 permanently uncloseable. 4.3.5 closes normally once the measurement is taken
  and §12.5 is satisfied.

**Resumption point:** when a suitable device is available, 4.3.5 resumes at **Android USB /
`chrome://inspect` instrumented navigation-performance measurement**, evaluated against the exact
then-current 4.3.5F targets.

**Measurement-integrity condition:** 4.3.6 must not silently modify or invalidate the deferred 4.3.5F
measurement contract. If 4.3.6 or later work materially changes the app-shell/navigation performance
surface before 4.3.5F is measured, the eventual measurement is interpreted against the **actual production
state at measurement time** and that circumstance must be recorded here. **Never create a historical claim
that the original 4.3.5 build was measured when later code is what was actually measured.**

**Roadmap edits made:** `docs/ROADMAP.md` — 4.3.5 heading status changed from `NEXT` to
`OPEN — VALIDATION DEBT` with a status block carrying the exception and the anti-inference guards · a
4.3.5F "Status — OUTSTANDING" note · a §4 overlap note on the critical path · new §10.8 preserved deferral ·
§13 Execution Order updated. **No phase was reordered, renumbered, or closed; no target was revised; no
implementation file was touched.**

This is a **sequencing exception, not a phase completion.**

---

## 2026-08-21 — Phase 4.3.6 owner decisions O1–O5 and R2 locked (design only)

**Decision (owner-approved, Effi):** following a read-only pre-implementation reconciliation audit of the
training-content and entitlement architecture, five owner decisions and one access-model decision are
locked for Phase 4.3.6. Recorded in `docs/ROADMAP.md` → Phase 4.3.6 → "Owner decisions — locked
2026-08-21". **This is a decision lock, not implementation.**

**Decisions:** O1 membership grants membership-included Programs while standalone purchases remain
independent and are never devalued · O2 Browse works at zero/one/many ownership, exposing catalog metadata
only and never protected session prescriptions · O3 the narrowest author mechanism sufficient to separate
private user Routines from platform-published ones, with no roles/grants system · O4 snapshot-only
history→Routine conversion with no identity guessing, no custom replacement, and no history mutation ·
O5 Programs stays inside Train with no fifth bottom-navigation tab.

**R2 — access model for the three live Programs.** `fat_loss_blueprint`, `muscle_gain`, and
`glute_builder` are each **membership-included AND standalone-purchasable**. Standalone purchases are
independent entitlements that survive absence, expiry, or cancellation of a membership. Scoped to these
three Programs only; future Programs may use any combination.

**Canonical directions approved:** evolve `workout_templates` into the canonical Routine (no third
workout-definition system) · converge `program_workouts` non-destructively toward Routine content plus a
Program→Routine relationship · create a real canonical Program catalog entity · keep `purchases`
authoritative for commerce with the Stripe webhook as its only writer and one shared entitlement resolver
above it. **No `subscriptions` table. No grants table.**

**Audit evidence that motivated these decisions** (read-only, no changes): no Program entity exists — a
Program is a text slug repeated across **nine** artifacts, one of which is the `purchases.product` CHECK
constraint, so selling a new Program requires DDL (now recorded as §10.9) · entitlement is interpreted at
**seven** independent decision points with divergent `status` predicates, one of them inside the
`program_workouts` RLS policy · `workout_templates` and `program_workouts` carry two hand-synchronised
JSONB exercise prescriptions · **230 of 610** logged exercise rows still carry legacy name-only identity,
which is why O4 forbids backfilling · production history shows 115 workouts, **zero** program-launched.

**Unresolved and explicitly deferred to Effi** — three production metadata conflicts blocking the CP1a
catalog backfill: Fat Loss "90 Day" vs "12-week" · Glute Builder goal (three sources disagree) · Muscle
Gain canonical display name. **An implementer must not silently resolve these.**

**4.3.5 is unaffected.** It remains **OPEN — VALIDATION DEBT**; 4.3.5F instrumented Android measurement
remains outstanding and its targets are unchanged. O5 removes the largest threat to that measurement by
keeping bottom navigation at the four destinations **Home · Train · Nutrition · Progress**, preserving the
p75 basis. The measurement-integrity condition still binds: later checkpoints touch Home's and Train's
authenticated bootstrap, so the eventual measurement must be interpreted against the actual production
state at measurement time and that circumstance recorded here.

No production code, schema, migration, RLS policy, Stripe configuration, test, or performance target was
changed. No Program was created and no Routine was converted. **CP1a has not started.**

---

## 2026-08-22 — Phase 4.3.6 CP1b changed the 4.3.5F measurement surface

**Recorded because 4.3.5F is still unmeasured.** Phase 4.3.5 remains **OPEN — VALIDATION DEBT**; the
instrumented Android navigation measurement has not been taken, and its targets are unchanged. Under the
measurement-integrity condition, any change to the app-shell/navigation performance surface before that
measurement must be recorded so the eventual numbers are interpreted against the real production state.

**What changed.** CP1b routed Program identity/catalog metadata through the canonical `public.programs`
catalog (`program-catalog.js`), retiring `PROGRAM_META`, `PROGRAM_URLS`, `GOAL_PROGRAM_MAP` and the
`schedules.js` `PROGRAM_NAMES` map. Home (`app.html`), Profile and Train (`workout.html`) now consume the
catalog; `workout-history.html` and `workout-complete.html` load the module as a cache reader only.

**Effect on the four measured destinations (Home · Train · Nutrition · Progress):**

- **First page load of a browser session** — one additional Supabase request for the 3-row published
  catalog, issued **in parallel** with an existing query (`purchases` on Home, the ownership check on
  Train) rather than sequentially. The number of *sequential* round trips on Home's critical path is
  unchanged.
- **Every later navigation in that session** — **zero** additional requests. The catalog is held in a
  session-scoped cache, so the repeat-navigation path the 4.3.5F warm target is judged on pays nothing.
- **Payload** — `program-catalog.js` (~6 KB unminified) is added to Home, Train, Profile,
  workout-history and workout-complete.
- **Nutrition and Progress are untouched.**
- Bottom navigation is unchanged at four destinations; no route, shell, or prefetch behaviour changed.

**Interpretation rule for the eventual measurement:** the Android p75 numbers, when taken, measure the
**post-CP1b** production state — not the original 4.3.5 build. That distinction must be stated when the
result is recorded. **No 4.3.5F target was changed.**

**Also recorded:** roadmap §10.10 — a latent `TRUNCATE` grant to `anon`/`authenticated` across the
`public` schema (Supabase default; `TRUNCATE` bypasses RLS). Verified **LOW** and not reachable through
PostgREST, deferred to a dedicated security checkpoint rather than fixed inside feature work.

---

## 2026-08-23 — Phase 4.3.6 CP2-RLS — `program_workouts` read policy aligned with the entitlement model

**Why this exists.** CP2b (migrating client entitlement call sites to the shared resolver) was **BLOCKED**:
the CP2a resolver would have returned *allow* for membership-included access and for `past_due`, while the
`program_workouts` RLS policy still required a standalone purchase with `status = 'active'`. A user would
have seen an unlocked Program and then received an empty workout. Rather than weaken the client or quietly
edit a live paid-content policy inside a refactor, database enforcement was aligned first, in its own
reviewed checkpoint.

**Before** — standalone ownership only, `active` only:

```sql
EXISTS (SELECT 1 FROM purchases p
        WHERE p.user_id = auth.uid()
          AND p.product = program_workouts.program_slug
          AND p.status  = 'active')
```

**After** — Branch S OR Branch M, mirroring `entitlement-core.js`. Migration
`align_program_workouts_entitlement_rls` (2026-08-23), applied with `ALTER POLICY` so the name, command
(SELECT) and role (`authenticated`) are preserved and the table is never momentarily unprotected:

- **Branch S — standalone ownership.** `p.product = program_slug` with status `active` or `past_due`.
  Deliberately independent of every catalog fact: a purchased Program stays readable even once it is
  un-published, retired, or withdrawn from sale. **Sellability is never an ownership condition.**
- **Branch M — membership.** `p.product = 'ai_membership'` with status `active` or `past_due`, **and** the
  catalog row for that slug has `included_with_membership = true` **and** `status = 'published'`. Draft
  and retired Programs are not part of the active membership library.

**Intentional widening.** This checkpoint deliberately widens SELECT for two previously denied cases:
membership-included access, and `past_due` during Stripe's dunning retry. `canceled` and `refunded` remain
denied, and `refunded` remains terminal. **No prescription content became public** — the policy is still
`TO authenticated` and still requires a qualifying purchase; anonymous access returns nothing.

**No `SECURITY DEFINER` helper was needed.** Ordinary RLS composition expresses the model correctly: the
nested `programs` lookup is itself filtered by the `programs` policy (`status = 'published'`). The policy
*also* states `g.status = 'published'` explicitly, so that if the `programs` policy is ever widened — for
an admin surface, say — the membership branch cannot silently begin granting drafts.

**Tested against real RLS** using `SET LOCAL role authenticated` with JWT claims, in rolled-back
transactions: 6 standalone cases, 7 membership cases, 4 mixed cases, plus anon denial — **17/17 as
expected**, including the two that matter most (a standalone purchase survives a retired + unsellable +
un-included Program; membership does **not** grant a draft or retired Program). Every synthetic row was
rolled back and verified gone: purchases still 5, programs still 3, `program_workouts` still 47, zero test
users leaked.

**Production equivalence: nobody gained or lost access.** Measured per real identity before and after —
the owner account still sees 16/15/16 prescriptions across the three Programs; the refunded-only account
still sees 0. The widening is entirely forward-looking.

**Rollback** (tested in a transaction; restores the previous `qual` byte-for-byte and re-denies
membership-only access):

```sql
ALTER POLICY program_workouts_read ON public.program_workouts
USING (EXISTS (SELECT 1 FROM public.purchases p
               WHERE p.user_id = auth.uid()
                 AND p.product = program_workouts.program_slug
                 AND p.status = 'active'));
```

**Unchanged:** `purchases` (rows, policies, `product` CHECK, webhook-only writes) · `programs` rows and
flags · `workout_templates` RLS · all grants (no write privilege widened; `program_workouts` still has
exactly one policy, SELECT) · Stripe · every application file. The §10.10 `TRUNCATE` debt was deliberately
**not** bundled in.

**Phase 4.3.5 remains OPEN — VALIDATION DEBT.** This is a database-only checkpoint: no page, bootstrap,
route, navigation, or payload changed, so the four-destination 4.3.5F measurement surface is untouched and
its targets are unchanged. **CP2b did not resume here and is not complete.**

---

## 2026-08-23 — Phase 4.3.6 CP2b — Program access centralized; `past_due` now live

**Approved behaviour change, stated plainly:** Program access for users in Stripe's `past_due` dunning
window changes **from denied to temporarily allowed**, and a qualifying membership now grants
membership-included Programs. This matches the CP2a policy and the CP2-RLS database policy. It is not a
pure refactor.

**Migrated onto `entitlement-core.js`:** the three Program pages (`program-fat-loss`,
`program-muscle-gain`, `program-glute-builder`), `workout.html` `loadRecommended`, and `program-state.js`
(`pgLoadOwnedPrograms` → **`pgLoadAccessiblePrograms`**, renamed because a membership grants access
without ownership). `profile.html` uses `entHasQualifyingMembership` for its billing card rather than a
fabricated Program object. Every page-local `\.eq('status','active')` and `.in('status', […])` on
`purchases` is gone; queries are now deliberately unfiltered so the resolver stays the only policy.

**4.3.5F measurement surface — changed again, recorded as required.** The Android measurement is still
outstanding, so this note keeps the eventual numbers attributable.

- **Home** — still **1** `purchases` request, still parallel with the catalog fetch. The query lost its
  `status` filter (same round trip, ~5 extra rows at current scale). Sequential round-trip count
  unchanged.
- **Train** — still **1** `purchases` request, still parallel with the catalog fetch.
- **Profile** — **2 → 1**. The Programs list and the billing card now share one fetch. *(Profile is not
  one of the four measured destinations, but the duplicate is genuinely gone.)*
- **Payload** — `entitlement-core.js` (~5 KB unminified) added to Home, Train, Profile and the three
  Program pages. **Nutrition and Progress do not load it** and are untouched.
- Bottom navigation, routes, prefetch and app-shell architecture are unchanged; **no 4.3.5F target was
  altered**.

**The eventual Android p75 therefore measures the post-CP2b state**, not the original 4.3.5 build and not
the post-CP1b state. That must be stated when the result is filed.

**Client ↔ database parity is now a matched pair.** The resolver and the `program_workouts` policy encode
the same rules, and `entitlement-consumers.test.js` pins that agreement case by case. **Changing one
without the other reintroduces the CP2b block.** One deliberate asymmetry is documented in those tests:
the resolver is publication-agnostic, because the catalog loader and the `programs` RLS both filter to
`status = 'published'`, so an unpublished Program never reaches the client to be resolved.

**Unchanged:** `program_workouts` / `workout_templates` / `purchases` / `programs` RLS · the
`purchases.product` CHECK · Stripe and the webhook as sole writer · progression, `user_programs`,
optional/progression mode, workout history and template execution · the public store page. No CP3 work.

---

## 2026-08-23 — Phase 4.3.6 CP3 — shared Routine contract extracted

**What.** `routine-core.js` now owns the Routine exercise PRESCRIPTION shape shared by
`workout_templates.exercises` and `program_workouts.exercises` — `name · exercise_id · sets · reps_low ·
reps_high · notes · rest_sec`. The two arrays have always had to match, and the code said so in comments,
but nothing enforced it. **No schema change, no migration, no RLS change, no database write.**

**Defaults are carried over verbatim, none invented:** `sets 3` (`TEMPLATE_DEFAULT_SETS`), `reps_low 8`,
`reps_high 12`, `rest_sec 90` — all previously inline in `saveTemplate` and `addTemplateExercise`. Read
paths never applied defaults and still do not.

**Identity is preserved, never repaired.** The core performs no lookup at all (asserted by test). A
canonical `exercise_id` is carried through; a name-only entry stays name-only. All 325 `program_workouts`
entries are name-keyed, and inventing ids for them would silently "fix" the protected identity debt in
roadmap §10.1. Resolution stays with the caller via `libraryExerciseId`, exactly as `saveTemplate` always
did it.

**Round-trip gate — measured against real data before merge.** All **512** live prescription entries (187
templates + 325 program) were verified read-only to already satisfy every normalizer invariant: names
trimmed and non-empty, integer sets ≥ 1, integer reps with `reps_high ≥ reps_low`, trimmed notes, non-zero
integer rest, and `exercise_id` string/null/absent. Normalization therefore **cannot alter any value**.
The 512 entries reduce to **40 distinct shapes**, and all 40 were round-tripped through the real module:

- **Semantic equality: 40/40 — zero semantic drift.**
- **Value drift: 0.** No stored value is changed by normalization.
- **Literal equality: 4/40.** The other 36 differ *only* by materializing `exercise_id: null` where the
  key was absent. That is the omitted-vs-null case, it is semantically identical to every consumer
  (`ex.exercise_id != null`), and it matches what the write path has always emitted. **No stored row was
  rewritten** — reads normalize in memory only.
- Idempotent, order-preserving, inputs never mutated.

**Consumers migrated** (all in `workout.html`): `saveTemplate`, `addTemplateExercise`,
`duplicateTemplate`, and `editTemplate`. The last two previously deep-cloned with
`JSON.parse(JSON.stringify(...))`; normalizing also deep-copies, so the no-shared-reference guarantee is
unchanged.

**Validation is deliberately narrow** — `valid` / `legacy_identity` / `invalid` only. Publish eligibility
is CP6 and history candidacy is CP7; a test asserts the CP3 module contains no publish/draft/candidate
vocabulary. A test also asserts CP3 added none of the CP4+ Routine metadata fields.

**4.3.5F:** `routine-core.js` (~6 KB unminified) is added to **Train only**; Home, Nutrition and Progress
do not load it, and no new network request, route, prefetch or navigation change was introduced. The
measurement surface is otherwise as recorded for CP2b.

**Unchanged:** all RLS · `purchases` and its CHECK · Stripe · progression, `user_programs`,
optional/progression mode, workout history, template execution · entitlement. **CP4 has not started.**

---

## 2026-08-23 — Phase 4.3.6 CP4 — `workout_templates` becomes the canonical Routine

**Additive schema + a security-safe RLS split. This checkpoint adds CAPABILITY, not behaviour: no
platform Routine exists, nothing is published, and READ exposure is unchanged for every user.**
Migration `routine_model_additive_columns_and_rls_split`.

**Columns added** (six): `description`, `goal`, `difficulty` — all nullable, existing rows stay null
rather than guessed · `tags text[] not null default '{}'` — metadata only, never entitlement or execution
input · `is_platform boolean not null default false` · `visibility text not null default 'private'`.
No column was dropped, renamed or retyped; **no row was rewritten**.

**Constraints:** `visibility in ('private','published')` · `goal in ('fatloss','recomp','muscle')` —
reusing the live `profiles.goal` vocabulary, no new taxonomy · and the structural one that matters,
`visibility = 'private' OR is_platform = true` — **a user-owned Routine can never be published**,
enforced by CHECK rather than by application code.

**Two fields were deliberately NOT added, with reasons:**

- **`status`** — it would duplicate `visibility` (both carrying `'published'`) and allow contradictory
  rows such as `status='draft'` + `visibility='published'`. Lifecycle belongs to the CP6 publishing
  workflow as **one** state machine, not two. `visibility` alone covers the security-relevant axis.
- **`source_workout_id`** — no consumer until CP7, and at 38 rows the later migration is trivial. Its
  semantics (snapshot, `ON DELETE SET NULL`, independence from live history) are best reviewed alongside
  the conversion code that writes it.

`tags` is the weakest-justified column added — it has no consumer before CP6 either — and is recorded as
such rather than presented as load-bearing.

**RLS split — the single `ALL` policy became four.** `workout_templates_own` (`ALL`, `auth.uid() =
user_id`) was replaced by explicit SELECT / INSERT / UPDATE / DELETE policies. **SELECT was NOT widened:**
it remains owner-only, so no user's read exposure changed. Platform-read arrives deliberately in CP6/CP8 —
schema capability and live publication are separate concerns.

- **SELECT** `auth.uid() = user_id`
- **INSERT** `WITH CHECK (auth.uid() = user_id AND is_platform = false AND visibility = 'private')`
- **UPDATE** `USING (auth.uid() = user_id AND is_platform = false)` + the same `WITH CHECK` — the USING
  clause stops a client touching platform rows, the WITH CHECK stops it promoting a row it owns
- **DELETE** `USING (auth.uid() = user_id AND is_platform = false)`

**Hard gate — 17/17 against real RLS**, using two real owners (8 and 7 private Routines) and rolled-back
transactions. Cross-user isolation: each owner sees exactly their own rows and zero of the other's;
anonymous sees none. Write protection, all correctly refused: insert for another user · insert with
`is_platform=true` · insert with `visibility='published'` · promote own row to platform · publish own row ·
both at once · update another user's row (0 rows affected) · delete another user's row (0 rows affected).
Permitted and confirmed: insert/update/delete of one's own private Routine. Every synthetic row was rolled
back and verified gone — still 38 rows, still 38 private and non-platform, owners still hold 8 and 7, 83
history links intact.

**Application compatibility: no code change was required.** All seven statements `workout.html` issues
today — saveTemplate insert and update, duplicate, loadTemplates, launch-by-id, `times_used` bump, delete —
were replayed under the new policies as the real owner and all succeeded unchanged. The new columns default
in a way that makes old queries valid.

**Rollback** (tested in a transaction; restores the prior policy exactly): drop the four policies and
recreate `workout_templates_own` as `FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() =
user_id)`. **The added columns should simply be left in place** — they are nullable or defaulted, no code
reads them, and dropping them is riskier than ignoring them.

**4.3.5F: no impact.** Schema and policy only; no application file changed, so no payload, request,
navigation, prefetch or app-shell change. Phase 4.3.5 remains **OPEN — VALIDATION DEBT**.

**Unchanged:** `program_workouts` (shape, RLS, data, launch reads — convergence is CP8) · `purchases`,
entitlement-core, CP2-RLS, Stripe · progression, `user_programs`, workout history. **CP5, CP6, CP7 and CP8
have not started.**

---

## 2026-08-23 — Phase 4.3.6 CP5 — Train Programs experience

**Programs now has a permanent home inside Train.** Train's start view had grown to five stacked sections
in one scroll (Recommended · My Workouts · One-Off Workout · History · My Exercises); adding Programs as a
sixth would have buried it. The five sections were regrouped into three panes behind a segmented control —
**Today · Workouts · Programs** — with **no section's internals changed**.

**Bottom navigation is untouched at four destinations** (Home · Train · Nutrition · Progress) per owner
decision O5. Pane state is view-local: no router, no history entry, no app-shell change.

- **Today** — Recommended + One-Off Workout (start something now)
- **Workouts** — My Workouts + History + My Exercises (the library)
- **Programs** — My Programs + Browse Programs

**My Programs / Browse.** Every card is classified by `resolveProgramAccess`; the page contains no
entitlement logic of its own. My Programs is the accessible subset; **Browse always shows the full
published catalog, including Programs the user already has** — hiding them would make the catalog look
broken once a user has everything. Badges are `Owned` (standalone) and `With membership`; membership
access is never described as ownership.

**Browse security boundary held.** The Programs pane reads `programs` only and **never**
`program_workouts`. Session count would have required querying protected prescription rows, so it was
**omitted rather than obtained by weakening RLS** — asserted by test. No prescription field appears on a
card, and all catalog strings are escaped.

**Progression honesty.** No progress is displayed on Program cards. There is exactly **one**
program-launched workout in production, and inventing completion states from that would be fabrication.
CTAs are `View Program` (accessible) or `Included with membership` / `Learn More` (not), all linking to the
canonical catalog `page_path` — no page path is hard-coded and **no new checkout surface was introduced**.

**4.3.5F measurement surface — changed, recorded as required.** The Android measurement is still
outstanding.

- **Train `purchases` requests: 1 → 1.** The recommended card and the Programs pane now share a single
  deduped fetch (`loadPurchaseRowsOnce`); before CP5 the recommended card fetched its own. Net requests are
  unchanged, and a second consumer was added for free.
- **Programs data loads only when the pane is opened** — Train startup pays nothing for it.
- **Catalog:** still the session-cached `pcLoadCatalog`, still parallel with the purchases read.
- **`user_programs`:** unchanged, still read only by the recommended card.
- **Payload:** Train only, roughly +3.5 KB CSS and +4 KB JS inline. Home, Nutrition and Progress untouched.
- No route, prefetch, bottom-nav or app-shell change. **No 4.3.5F target altered.**

The eventual Android p75 therefore measures the **post-CP5** state.

**Responsive validation — desktop browser simulation, NOT real-device.** The shipped CSS and card-rendering
code were rendered in fixed-width iframes at **320 / 390 / 430 px**: zero horizontal overflow at every
width, zero Program-name clipping, cards scaling 296 / 366 / 406 px. Two tap targets measured **38 px and
40 px** and were raised to a **44 px minimum** as a result. Real-device confirmation is still owed and is
not claimed here.

**Unchanged:** CP4 Routine metadata (`is_platform`, `visibility`, `tags`, …) stays unread — CP5 is built on
the Program catalog, not Routine metadata · `program_workouts` shape, RLS, data and its two execution reads
· entitlement-core, CP2-RLS, `purchases`, Stripe · progression and workout history. **CP6, CP7 and CP8 have
not started.**

---

## 2026-08-24 — Phase 4.3.6 CP6 — controlled Routine publishing

**The first platform authoring capability. Publishing is a privileged, server-authorized action; normal
users remain private-only and cannot promote or publish anything.**

**No new lifecycle column.** CP4's decision holds — `is_platform` + `visibility` express every state:
`user_private` (false/private) · `platform_draft` (true/private) · `platform_published` (true/published) ·
unpublish returns published → private. The fourth combination is impossible by database CHECK, which makes
"a user can never publish their own Routine" **structural** rather than a policy detail.

**Privileged identity — config, not schema.** `/api/routine-admin` verifies the caller's Supabase bearer
token server-side (the same `getUserFromToken` pattern as `/api/ai-food-parse` — a client-supplied user id
is never trusted), then requires that id to appear in **`ROUTINE_ADMIN_USER_IDS`**, a server-only
environment variable. No roles table, no grants table, no RBAC. **It fails closed: unset ⇒ nobody is
authorized.**

> ⚠️ **Deployment step owed by Effi.** `ROUTINE_ADMIN_USER_IDS` is not yet set in Vercel, so the endpoint
> currently refuses every caller. That is the intended safe default, but authoring stays inert until the
> variable is configured with the owner's Supabase auth user id.

**Six privileged actions**, one endpoint: `list` · `get` · `create` · `update` · `publish` · `unpublish`.
`buildPatch` deliberately cannot accept `is_platform` or `visibility`, so **a save can never publish** —
publication is only ever its own explicit action, re-validated server-side at the moment it happens.

**Publish eligibility** is centralized in `routine-lifecycle.js` (pure, shared by server and tests):
platform-owned · not already published · non-empty name · description present · goal in
`fatloss|recomp|muscle` · at least one exercise · no malformed prescription · **every exercise carries a
canonical `exercise_id`**. Reasons accumulate as stable codes so the author is told everything to fix.

**Identity safety.** Name-only entries are rejected as `legacy_identity`. A user custom exercise is blocked
**by the shape of the CP3 contract** — it carries only `exercise_id`, so a custom-derived entry arrives
null and fails the same check. Nothing is resolved, guessed or backfilled; a test asserts the lifecycle
core references no lookup of any kind.

**RLS: SELECT was NOT widened.** No consumer needs published Routine reads — CP5's Programs UI is built on
the Program catalog and CP8 owns Program→Routine — so the CP4 owner-only policy is untouched. Platform
rows are managed entirely through the service-role path. Verified **9/9 against real RLS** in a rolled-back
transaction: a normal user cannot set `is_platform`, cannot publish, cannot promote an existing own row,
cannot edit or delete a platform row (0 rows affected), and **cannot see platform drafts or published rows
at all**; anonymous sees nothing; own-Routine access is unaffected. Every synthetic row rolled back — still
38 routines, 0 platform, 0 published.

**Secret containment (hard gate):** no `SERVICE_ROLE`, `ROUTINE_ADMIN_USER_IDS` or `process.env` appears in
any browser-delivered file. The allowlist is referenced only by the server route and its test. The studio
page holds no user id, no email allowlist and no client-side role check — it calls the API and renders
whatever the server permits, treating a 403 as "not an author".

**Authoring surface:** `routine-studio.html`, an internal page that is **unlinked from all navigation** and
`noindex`. It reuses `routine-core.js` for the prescription contract and shows a real preview — name,
description, goal, difficulty, tags and the ordered prescription — **without ever changing visibility**.
Publish requires an explicit confirmation dialog showing name, exercise count, goal and the eligibility
verdict. It conforms to the repo-wide error-reporter and PWA-metadata invariants rather than exempting
itself.

**4.3.5F: no impact.** Home, Train, Nutrition and Progress load none of the authoring code — asserted by
test. No payload, request, navigation or app-shell change. Phase 4.3.5 remains **OPEN — VALIDATION DEBT**.

**Rollback:** remove the endpoint and the studio page, or simply unset `ROUTINE_ADMIN_USER_IDS` — which
alone disables all authoring. Any platform rows can be unpublished (`visibility` → `private`); nothing
needs deleting, and no user data is involved.

**Unchanged:** `program_workouts` shape, RLS, data and both execution reads · CP5 Programs UI · entitlement,
`purchases`, Stripe · all 38 user Routines, still private and non-platform with zero automatic changes.
**CP7 and CP8 have not started.**

---

## 2026-08-25 — Phase 4.3.6 CP7 — workout history → private Routine drafts

**Conversion is copy-only and user-confirmed.** It creates private user Routines, never mutates history,
never guesses exercise identity, and does not begin Program→Routine convergence.

**The audit changed the design.** Of **121** completed workouts only **13 (11%)** are fully canonical; **106
(88%)** contain a custom or name-only exercise (645 entries: 53% canonical, 11% custom, 36% legacy). Manual
identity resolution is therefore the *dominant* path, not an edge case, so the review screen is built around
resolving exercises rather than confirming a name.

**Deterministic derivation**, grounded in that data (1838 of 1899 sets qualify; `is_warmup` unused; all notes
fields empty): a set counts only if completed, not a warm-up, and carrying positive whole reps. `sets` is
their count, `reps_low`/`reps_high` their observed min and max. Rest has no source in history so it takes the
CP3 default, **flagged as defaulted and disclosed in the UI**. Notes are empty — performance logs are not
coaching notes. **Historical load is never carried**: the contract has no load field and CP7 invents none.

**Identity is preserved, never repaired.** Canonical carries through; custom and name-only entries are
surfaced for the user to replace through the normal exercise picker. An explicit pick is the only thing that
grants identity, and a non-canonical pick is refused rather than stored. **The CP3 contract was not widened**
to hold custom identity.

**Provenance:** `workout_templates.source_workout_id uuid NULL` → `workouts(id)` **ON DELETE SET NULL**,
never CASCADE — a Routine is a snapshot, so deleting history costs it a breadcrumb and nothing else. No
unique constraint: converting the same workout twice is allowed. No index (39 rows, owner-scoped). Existing
rows unaffected.

**Review UX:** Train → Workouts → History → *Save as Routine* → review → *Create Routine*. A **full view,
not a sheet** — no scroll lock, no focus trap, no dialog close-event semantics, applying the CP6 lesson
directly. Create is disabled until every flagged item is resolved, eligibility is re-checked at submit, and
cancelling or leaving by any path discards the draft. The button renders only where conversion can be
completed, so `workout-history.html` gets no dead-end control.

**Live production validation** (browser, authenticated): all 10 loaded workouts analysed as `needs_review` —
matching the 88% audit figure. A 9-exercise workout with 6 flagged entries was resolved through the real
picker and created as a private Routine. **History immutability was proven sharply**: after conversion the
source workout still held **6 custom + 3 canonical** exercises while the Routine held **9/9 canonical**, and
the workout's `updated_at` still equals its `created_at` — it has never been written. The Routine was then
deleted through the ordinary user path and history remained complete (9 exercises, 27 sets). Final state: 121
workouts, 39 Routines, 0 test rows left.

**Unchanged:** `program_workouts` shape, RLS, data and both execution reads · CP6 platform authoring and its
validation row · entitlement, `purchases`, Stripe · CP5 Programs UI. `routine-history.js` loads on **Train
only**. **CP8 has not started.**

---

## 2026-08-25 — Phase 4.3.6 CP8a — Program sessions migrated onto canonical Routines

**Schema and data only. No RLS change, no runtime cutover** — Programs still execute from
`program_workouts`. CP8b owns the entitlement-scoped read policy and the execution switch; splitting them
keeps the riskiest change (widening Routine SELECT) in its own reviewed step.

**The identity gate passed cleanly.** All **40** distinct Program exercise names matched a canonical
`exercises` row by **exact equality** — 0 alias, 0 fuzzy, 0 unmatched, 0 ambiguous. **No migration map was
needed and nothing was guessed.** A dry run over all 325 entries before any write confirmed they already
satisfied the CP3 contract, so the only change to any prescription is **adding `exercise_id`**.

**Relationship model — `program_routines`.** Placement lives on the relationship, never on the Routine, so
a Routine can be reused across Programs: `program_id` → `programs`, `routine_id` → `workout_templates`
**ON DELETE RESTRICT** (a live Program must not lose its structure silently), `session_key`, `sort_order`,
and `legacy_program_workout_id` **UNIQUE** — provenance and idempotency in one field. `unique(program_id,
session_key)` mirrors the legacy `unique(program_slug, session_key)`.

**`session_key` is the linkage, not `sort_order`.** Session keys are unique per Program (16/15/16) and are
what `startProgramSession()` and the `schedules.js` training-days mapping key on; `sort_order` is a
non-unique display hint (only 10/4/10 distinct values) carried across verbatim. No periodization concept
was invented — no phases, blocks, cycles or day-of-week.

**Migration result — 47 sessions, 325 entries, ZERO semantic drift** on name, sets, reps_low, reps_high,
notes, rest_sec, session name, sort order and array length. All 325 carry a canonical `exercise_id`; all 47
Routines are `is_platform=true, visibility='published'`, owned by the platform account and with `goal`
inherited from the parent Program. Per Program: fat_loss 16/16, muscle_gain 16/16, glute_builder 15/15.
**Idempotent** — 0 sessions remain unmigrated, so a re-run is a no-op.

**Nothing else moved:** 38 user private Routines unchanged · 121 workouts and 1899 sets unchanged · 1
progression row and 5 purchases unchanged · all 47 legacy `program_workouts` rows **retained intact** for
rollback. The CP6 validation draft is still `platform / private` and has **0 relationships** — a draft can
never be a Program session.

**Rollback (CP8a):** drop `program_routines` and delete the 47 migrated platform Routines. Nothing reads
them, no user data is involved, and `program_workouts` is untouched and still the runtime source.

**Known follow-up:** the migrated Routines have no `description`, so they would not pass the CP6 publish
eligibility rule if an author later unpublished and republished one through Routine Studio. That rule was a
CP6 design choice for standalone platform Routines and is arguably too strict for a Program session, whose
description lives on the Program. Recorded rather than silently relaxed.

**Phase 4.3.5 remains OPEN — VALIDATION DEBT.** CP8b and CP8c have not started.

---

## 2026-08-25 — Phase 4.3.6 CP8b — entitlement-scoped Routine reads + execution cutover

**Program execution now runs on canonical Routines. `program_workouts` has ZERO normal runtime
prescription reads** and is frozen rollback data.

**A real problem caught before applying RLS.** A policy's subqueries are themselves filtered by the
referenced table's RLS. The first draft joined `programs` for the standalone branch — but the `programs`
policy exposes only `status='published'`, so a standalone owner of a **retired** Program would have been
denied their own purchased content, breaking the rule that standalone ownership survives catalog changes.
The fix is a second permissive policy, `programs_read_purchased`: a Program is readable when published **or
purchased**. Nothing new leaks, and it is independently correct. **No `SECURITY DEFINER` was needed.**

**Final Routine SELECT:** own rows, **or** a Routine that is `is_platform` **and** `published` **and**
linked through `program_routines` to a Program the caller is entitled to. `program_routines` has its own
entitlement-scoped read policy referencing only `programs` + `purchases` (no recursion), and **no write
policy at all** — relationship writes stay service-role only. The entitlement predicate is restated in both
policies so loosening one cannot silently widen the other.

**17/17 verified against real RLS**, in rolled-back transactions. Standalone `active`/`past_due` allow,
`canceled`/`refunded` deny. **Standalone ownership survived every catalog change** — un-sellable, excluded
from membership, and retired all still allowed. Membership allowed only for published + included Programs
(excluding one Program correctly dropped visibility 47 → 31). No purchase, a known Routine id, and a known
relationship id all returned **0 rows** — and a platform **draft linked by mistake was still denied**.

**Cutover:** `applyTemplateRanges` and `startProgramSession` in `workout.html`, plus both
`workout-complete.html` reads, now resolve through `program_routines → workout_templates` in **one
protected query** (embedded `programs!inner` + `workout_templates!inner`) normalized by the shared CP3
contract. **There is deliberately no runtime fallback to legacy data** — a silent fallback would restore
dual authority and mask defects. Rollback is a deployment action, not a runtime branch. No dual writes.

**`routine_in_use` unpublish guard:** a published Routine assigned to a Program is refused with HTTP 409
before any visibility write. Nothing cascades, nothing is deleted; the author must detach or replace first.
Assignment is validated server-side against the **stored** row — only a published platform Routine can
become live Program content, so a user's private Routine and a platform draft are both refused.

**Description is now optional** (owner decision F). `missing_description` no longer blocks publishing
anywhere; it was briefly required and would have made the 47 migrated Program sessions unpublishable, since
a session's description belongs to its parent Program. Identity and prescription requirements are
unchanged — legacy identity, empty prescriptions and missing goal still block.

**Unchanged:** progression (`user_programs`), history snapshot semantics, purchases, Stripe, CP5 Programs
UI, CP6 authoring, CP7 conversion and `source_workout_id`, all 38 user private Routines, and all 47 legacy
`program_workouts` rows.

**Rollback:** restore the two runtime reads to `program_workouts`, revert the three policies (drop
`programs_read_purchased` and `program_routines_read_entitled`, restore `workout_templates_select` to
`auth.uid() = user_id`). Leave the 47 Routines, 47 relationships and legacy rows in place — no user,
history, progression or purchase data is involved.

**4.3.5F surface note:** Program session loading changed from one legacy query to one embedded canonical
query — same request count, no Train bootstrap change, and Today/Programs do not eagerly fetch
prescriptions. **Phase 4.3.5 remains OPEN — VALIDATION DEBT.** CP8c production validation has not started.

---

## 2026-08-26 — Phase 4.3.6 CP8c — production validation of Program → canonical Routine convergence

**Verdict: CP8c — PRODUCTION VALIDATED. No defects. No code changed.** Validated against production
`e9277e2` on `musclemotivation.fit`, confirmed by fetching the live `workout.html`,
`workout-complete.html` and `routine-lifecycle.js` and diffing them byte-for-byte against local `e9277e2`.

**Canonical execution proven at the network layer**, not inferred from a working page. Starting a Program
session issued exactly one prescription request —
`GET /rest/v1/program_routines?select=session_key,sort_order,programs!inner(slug),workout_templates!inner(id,name,exercises)&session_key=eq.glute_b&programs.slug=eq.glute_builder` → 200.
Across every observed request in the whole pass: **0 runtime reads of `program_workouts`.** All 47 legacy
rows remain present, intact and unused.

**Prescription parity was measured across all 47 sessions, not a sample.** Every canonical Routine is
byte-identical to its legacy row on name, order, sets, reps_low/high, rest_sec and notes — **47/47
identical, 0 drift, 0 session-name drift** — with the single intended CP8a enrichment that **325/325
exercises now carry a canonical `exercise_id`** where legacy carried none.

**Live run:** Train bootstrap issued 8 requests and **eagerly loaded no protected Program prescriptions**;
the Programs pane added **zero** requests (catalog from the CP1b sessionStorage cache, purchases fetched
once). Started an **optional** Glute B session — correct identity (`glute_builder`/`glute_b`/`optional`),
7 exercises, 22 sets matching 4+3+3+3+3+3+3. Reloading the start URL in a **fresh second tab** resumed the
same workout id and created **no duplicate**; plain `workout.html` resumed it with the timer continuing.
The snapshot wrote all 7 exercises with canonical `exercise_id` and `user_exercise_id` NULL, so the session
does not depend on future live Routine reads. **Progression was not mutated** — one `user_programs` row,
`updated_at` unchanged, no new row, no advancement. Every request returned 200; no console errors.

**Security, verified live rather than only in tests.** Unauthenticated PostgREST returned **0 rows** for
`workout_templates`, `program_routines`, `programs` and `program_workouts`, including **by exact Routine
id** and through the embedded join — knowing an id grants nothing. Authenticated, the owner saw **exactly
their own 7** of 38 private Routines. The privileged endpoint refused an unauthenticated call and a garbage
bearer with **401**. **`routine_in_use` confirmed in production:** unpublishing the assigned `Glute B`
returned **409** naming the blocking assignment, and the Routine stayed published with its relationship
intact. Assigning the CP6 draft was refused **422 `platform_draft`**; assigning a user's private Routine
was refused **422 `user_private`**. Every refused write left **zero residue**.

**Isolation held.** The CP6 draft remains private, unassigned, absent from Train and from Program session
lists, and visible only in the Studio (which showed exactly 47 PUBLISHED + 1 DRAFT). No user Routine has an
assignment; all 47 assignments map 1:1 to distinct published platform Routines. CP7's review flow still
opens with its "Your workout history is not changed" promise, deterministic derivation and custom-exercise
identity gating.

**Data integrity: zero drift.** Every pre-validation count was restored exactly — 3 published Programs, 47
relationships, 47 published platform Routines, 1 draft, 38 private Routines, 47 legacy rows, 5 purchases,
1 `user_programs`, 121 workouts, 0 incomplete, 645 `workout_exercises`, 265 PRs. The validation workout was
removed through the normal Discard flow; **no direct-SQL deletion of user data.**

**Observation, not a regression — dormant legacy sessions.** 10 of the 47 migrated sessions are unreachable
through `schedules.js` (`push`/`pull`/`legs` in both fat-loss and muscle-gain; `session_a`/`session_b`/
`session_c`/`upper` in glute-builder). The identical 10 were equally unreachable in `program_workouts`
**before** CP8 — the migration faithfully preserved them rather than silently dropping content. Reachable
counts render exactly (glute_builder shows 11 of 15).

**Observation, not a regression — previous-performance chattiness.** Loading 7 exercises issues ~48
`workout_exercises`/`workouts`/`workout_sets` requests via the Phase 4.2.1J ID-first history matching.
This is pre-existing and unrelated to CP8, which added exactly **one** request. Recorded, not fixed.

**Not validated, and not claimed.** Narrow-viewport probes at 320/390/430 could not be performed — window
resizes reported success but the page viewport stayed at 1440. CP8b's diff contains **zero** CSS, style or
class changes, so no layout surface exists for a mobile regression, but no mobile rendering was observed.
No authenticated-but-unentitled identity exists on this account, so that path remains covered by the CP8b
17/17 RLS matrix, not by live observation. **Phase 4.3.5 remains OPEN — VALIDATION DEBT.**

**Phase 4.3.6 is NOT closed.** The CP0–CP8c training-content track is complete and production-validated,
satisfying **4.3.6A, B, C, D, E, F, G and L**. Three lettered scope items remain unbuilt: **4.3.6H**
(exercise detail surface — no UI reads `instructions`/`coaching_cues`/`common_mistakes`), **4.3.6I**
(deterministic substitution engine — `exercise-core.js` carries `equipment_substitution` relationship
edges as a foundation, but there is no Swap engine API or surface; the roadmap requires this **before**
Coach can swap exercises at 4.7.5), and **4.3.6J** (exercise favorites & recents — absent entirely).
**4.3.6K** remains protected planned content. The phase exit criterion is therefore not yet met.

---

## 2026-08-26 — Phase 4.3.6H — reusable exercise detail surface

**Scope: read-only display architecture. No schema change, no migration, no content edit, no user-data
mutation.** One shared surface now exposes the curated catalog metadata that had been carried on
`public.exercises` since Phase 4.2.1E and read by no UI.

**Correction to the CP8c record.** That entry described 4.3.6H as surfacing
`instructions`/`coaching_cues`/`common_mistakes`. The production table has **`instructions` and `tips`**;
there is **no `coaching_cues` column and no `common_mistakes` column**, and none was added here. The
roadmap's "common mistakes **where represented**" is satisfied vacuously — it is not represented. Adding
that content is content work, not display work, and stays out of scope.

**Production data audit (141 canonical rows, all `is_active`).** `instructions` 141/141 (100%), `tips`
141/141 (100%), `equipment` 141/141, `primary_muscle` 141/141, `movement_pattern` 141/141, `category`
141/141, `difficulty` 141/141, `force_type` 141/141; `secondary_muscles` 90/141 (**63.8%** — the only
partial field, and the one section that legitimately disappears). Every row has usable detail content, and
the prose is real curated copy, not placeholder. **No content-hardening debt for canonical exercises.**

**The degraded paths are the common case, not an edge case.** All **142** `user_exercises` rows (141
active) carry **zero** metadata — `category` is populated on **0** of them — so a custom has nothing but a
name. Of 645 `workout_exercises`, **230 (35.7%)** are legacy name-only. Both are handled explicitly rather
than as an afterthought.

**`exercise-detail.js` — pure, DOM-free, fetch-free, DB-free.** Reuses `ExerciseLog.identityType`, so
display identity can never drift from logged identity. Its binding rule: canonical guidance is shown
**only** when the reference carries an `exerciseId` **and** the supplied catalog row's `id` equals it.
There is **no name matching, no normalization fallback and no fuzzy resolution anywhere in the module** —
a same-named custom, a legacy row, an invalid dual-id reference, and a mismatched/stale fetch each yield an
honest note instead of another exercise's instructions. Absent fields are **omitted**, never rendered as
"N/A" and never replaced with generated advice; `instructions` and `tips` stay **distinct sections**
because the data model separates them. `force_type`, `tracking_type`, `default_unit`, the boolean flags and
the raw `exercises.id` are deliberately not surfaced, and `category` is omitted as a near-duplicate of
`movement_pattern` that is already the picker subtitle.

**Surface.** A read-only bottom sheet on `workout.html` opened through `mm-sheet.js`, inheriting scroll
locking, focus capture/restore, Escape, backdrop dismissal and stacking rather than reimplementing them.
It stacks above the picker, so opening details from a result row preserves the search text and filters.
**Three entry points, one implementation:** the active-workout exercise card, the picker result row, and
the Routine/template editor row.

**Workout safety is structural, not promised.** The sheet holds no editable control and its only action is
Close; no detail code path calls `insert`/`update`/`delete`/`upsert`, the rest timer, or any set mutation.
Both properties are pinned by tests. Detail and select are **separate sibling buttons** in a picker row —
the details button does not carry the select handler, so reading about an exercise cannot add it.

**Performance.** The Train bootstrap is **unchanged** — prose was deliberately kept out of
`loadExerciseLibrary()` (~27KB across 141 rows for data only the tapped exercise needs). The sheet renders
instantly from the classification metadata already in memory, then lazily fetches one exercise's prose by
id and caches it; a reopened exercise issues **no request**, and a custom or legacy reference issues **none
ever**. Transient failures are not cached, so a reopen retries.

**Security.** Reads `public.exercises` only, under the user's own token, scoped `.eq('id', …)`. That table
is authenticated-readable by design (canonical content is not user data); `user_exercises` stays
owner-scoped and is never read by this path. No new access path, no service-role use, no RLS change.

**Tests.** `exercise-detail.test.js` (22) covers the data matrix — full/partial/absent metadata, malformed
and null input, and the anti-fabrication cases (custom named exactly like a canonical, legacy handed a
canonical row, mismatched row, dual-id reference). `exercise-detail-ui.test.js` (23) pins the structural
contracts: read-only sheet, distinct select/detail actions, id-only identity, 44px targets, wrapping, ARIA
labelling, lazy+cached fetch, and bootstrap purity. Two pre-existing tests were updated rather than
weakened: the picker identity assertion now also pins that a custom id rides only in the custom slot, and
the mm-sheet consumer contract was rewritten from a magic count to the invariant it always meant —
**browsing surfaces may be swipe-dismissible; destructive confirmations may not** — plus a new assertion
that a swipeable sheet holds no input.

**`npm run verify` green:** 2089 pass / 0 fail (2103 total), nutrition evaluation 100% (286/286),
false-confidence 0%, both strict benchmarks pass.

**Phase 4.3.5 remains OPEN — VALIDATION DEBT.**

**Phase 4.3.6 remains OPEN.** 4.3.6H is complete; **4.3.6I** (deterministic substitution engine) and
**4.3.6J** (favorites & recents) are still unbuilt, and **4.3.6K** remains protected planned content. No
substitution, swap, favorite, recent or AI-generated coaching behavior ships here. Exercise media remains
at **5.1.6** — the table has no media column and none was added.

---

## 2026-08-27 — Phase 4.3.6I — deterministic exercise substitution engine

**Scope: runtime/editor behaviour. No schema change, no migration, no content edit, no AI, no
favorites/recents.** Swap lets a user replace one exercise with an appropriate alternative while the
surrounding prescription and workout state survive intact.

**The dormant foundation is now consumed.** `exercise-core.js` has carried `equipment_substitution`
relationship edges since 4.2.1E with **zero consumers**. Rather than build on that graph alone — it is
family-keyed, and deliberately gives isolation/core/rotation no cross-family net, so isolation work
would have had almost no candidates — the engine ranks over structured metadata and reuses
exercise-core's `normalizeEquipment` / `getExerciseFamily` and `exercise-log`'s `identityType`, so
equipment vocabulary and identity never fork.

**Taxonomy audit (141 canonical rows).** `primary_muscle` 19 values, `equipment` 8 (Bodyweight 34,
Dumbbell 26, Barbell 23, Machine 23, Cable 21, Band 8, Smith 5, Kettlebell 1), `force_type` 3,
`tracking_type` 6 (**weight_reps 104, bodyweight_reps 27, time 5, weighted_bodyweight 3, distance 1,
time_distance 1**), `default_unit` 4 (lb 134, sec 5, m 1, mi 1), `movement_pattern` 12.

**Two taxonomy gaps found and handled without editing the library.** (1) `primary_muscle` is
fragmented — Chest/Upper Chest, Back/Lats, Shoulders/Front Delts, Biceps/Brachialis, Abs/Core are the
same training target, and strict string equality would strand every singleton at zero candidates. A
curated `MUSCLE_GROUP` equivalence table resolves this. It is deliberately **narrower** than
exercise-core's `MUSCLE_REGION`, which folds biceps and triceps into one "arms" region — correct for
gating relationship edges, far too coarse here, since it would let a curl stand in for a pushdown.
**Rear Delts is deliberately NOT merged into Shoulders** (a pulling muscle must not enter the pressing
group). (2) `tracking_type` mixes rep, time and distance semantics.

**Two hard gates, then a tier, then a score.** A candidate is ineligible unless it shares the source's
**muscle group** and its **tracking class** (rep-based types are mutually compatible; time, distance
and time_distance are each their own class and **no conversion is invented**). Eligible candidates are
tiered **Best matches** (same `movement_pattern`) vs **Other options**, then ordered by named
`SUB_WEIGHTS` — family 40, force type 12, equipment 10, load style 4, laterality 6, secondary overlap
≤6, difficulty 4/2, exact tracking 5 — with **score desc → name → id** tie-breaking, so the same
inputs always yield the same order regardless of catalog order. Equipment is a ranking signal, never
an eligibility gate: substitution is usually equipment-driven, so options must vary.

**Coverage: 136/141 (96.5%) have ≥1 candidate; 132/141 have ≥1 best match; average 12.7 candidates.**
The five with none — Farmer Carry, Hip Adduction, Incline Treadmill Walk, Treadmill Run, Wall Sit —
are genuinely alone in their (muscle × tracking) cell. **Returning nothing is the correct answer**;
the alternative is suggesting something wrong. Pinned in tests so a metadata regression surfaces.

**Prescription is preserved; identity is what changes.** A Routine swap rewrites `name` +
`exercise_id` and **writes none of** `sets` / `reps_low` / `reps_high` / `rest_sec` / `notes`. An
active-workout swap **UPDATEs `workout_exercises` in place** — never delete+insert — so the row id,
its `workout_sets`, `order_index` and the workout itself survive, and no second workout can appear.
The set COUNT is kept, but loads are **re-seeded from the new exercise's own recommendation** and typed
reps cleared: 185 lb of bench is not a dumbbell-press starting weight. Stale previous-performance and
history are dropped and reloaded ID-first (4.2.1J). No progression or PR logic runs.

**Completed work is never reattributed (§16 locked rule).** Swap is **blocked** once the exercise has
any completed set, with an explanatory dialog — the schema cannot say "the first two sets were a
different movement", so the only safe answer is to refuse. The guard is enforced **twice**: when the
sheet opens and again at the commit boundary, since a set can be completed while the sheet is open.

**The Program source is immutable by construction.** A Program session reads its prescription from the
platform Routine at start time and never writes back. Tests assert that **no swap code path references
`workout_templates`, `program_routines`, `programs` or `program_workouts`**, and that the only tables
`applySwap` touches are `workout_exercises` and `workout_sets` — this session's own snapshot rows.

**Custom and legacy sources fabricate nothing.** Neither carries usable metadata, so both return no
algorithmic suggestions and an honest note, and route to **"Choose another exercise"** — the existing
picker in a new `swap` mode (no second search engine). A manual pick funnels through the **same**
`applySwap` path as a ranked candidate, so semantics can never diverge.

**Entry points:** a Swap icon on the active-workout card, and the 4.3.6H detail sheet's Swap action in
editable contexts. The picker's detail view stays informational — offering a swap beside "add this
exercise" would be ambiguous. Swap is deliberately **not** a fifth icon in the Routine editor row:
five 36px controls would leave ~64px for the name at 320px.

**No AI and no network.** The engine is pure (DOM-free, fetch-free, Supabase-free) and computes
synchronously over the catalog `loadExerciseLibrary()` already holds, so opening Swap costs **zero
requests** and the Train bootstrap is unchanged.

**Tests.** `exercise-substitution.test.js` (29, incl. the full real-catalog safety sweep) and
`exercise-substitution-ui.test.js` (34). Three pre-existing tests were updated to the invariants they
actually mean rather than weakened: the detail sheet's "no mutating control" now allows navigation to a
guarded flow while still forbidding direct writes, and the mm-sheet consumer contract adds the swap
sheet to the swipe-dismissible set plus a no-input assertion for it.

**`npm run verify` green:** 2152 pass / 0 fail (2166 total), nutrition evaluation 100% (286/286),
false-confidence 0%, both strict benchmarks pass.

**Phase 4.3.5 remains OPEN — VALIDATION DEBT.**

**Phase 4.3.6 remains OPEN.** 4.3.6H and 4.3.6I are complete; **4.3.6J** (favorites & recents) is still
unbuilt and **4.3.6K** remains protected planned content. No favorite, recent, pinning or popularity
signal ships here.

---

## 2026-08-27 — Phase 4.3.6J — exercise favorites & recents

**Scope: one narrow additive table plus picker/detail UI.** No history mutation, no Program or Routine
change, no exercise-library change, no AI, no reordering.

**Favorites are explicit; Recents are derived.** A favorite exists only because the user tapped a star.
A recent exists only because the user actually **trained** the exercise — opening a picker, viewing a
detail sheet or seeing a substitution suggestion is deliberately **not** use, and tests assert the
detail path never touches recents.

**`public.user_exercise_favorites` (migration `create_user_exercise_favorites`).** Identity-only:
`exercise_id` **XOR** `user_exercise_id` (CHECK), owner-scoped RLS (`auth.uid() = user_id`, using +
with check), all three FKs **ON DELETE CASCADE**, and an index on `(user_id, created_at desc)`. The row
stores **no name**, so a rename can never break or stale a favorite and there is no string that could
be rendered after the exercise is gone. Unlike `user_food_favorites` — a denormalized snapshot, because
USDA foods have no local id — exercises have stable ids, so nothing else needs storing.

**RLS alone was insufficient, as in 4.2.1K.** The policy constrains `user_id` but not the *referenced*
row, so a user could have stored a favorite pointing at another user's custom exercise. Trigger
`enforce_fav_custom_owner` closes it, mirroring `enforce_pr_custom_owner`. Verified live: a real
cross-user insert attempt was **blocked**, alongside XOR-rejects-both-null, XOR-rejects-both-set and
duplicate-blocked — all five checks PASS with zero residue.

**Defect found in production validation and fixed (`fix_user_exercise_favorites_plain_uniques`).** The
first migration created **partial** unique indexes (`WHERE ... is not null`). Postgres only matches a
partial index to `ON CONFLICT` when the statement repeats the same WHERE predicate, which PostgREST's
`onConflict` does not emit — so **every favorite insert failed with 42P10** and silently rolled back.
This is precisely the trap recorded in CLAUDE.md §9. Replaced with **plain** uniques, which are also
semantically correct here and are the shape 4.2.1K used on `personal_records`: NULLs are distinct, so
the many custom favorites (`exercise_id` NULL) never collide while duplicates of the same exercise
still conflict. Re-verified live: duplicate canonical blocked, second canonical allowed, **multiple
custom favorites coexist**, duplicate custom blocked. The optimistic-rollback path behaved correctly
throughout the failure — no corrupt state, no phantom favorite.

**Recents: derived, bounded, deduped.** The user's **15 most recent completed workouts** → their
exercises → dedupe so the **newest occurrence wins** → cap at **8**. No recents table; recents are a
view of history, and history is never written to maintain them. Two bounded owner-scoped reads, batched
(`.in('workout_id', …)`), never N+1.

**Identity, never names.** Canonical favorites key by `exercises.id`, custom by `user_exercises.id`.
Legacy name-only history has **no** stable identity, so `identityKey()` returns null — it yields no
favorite control and never becomes a canonical recent. That is a property of the model, not a UI rule.
Inactive canonicals and archived/deleted customs are omitted from the shortcuts **while their
preference rows survive** (§34). Verified live: the detail sheet rendered **no control at all** for a
legacy reference, and a favorited custom stamped `user_exercise_id` with `exercise_id` NULL.

**Action isolation.** The favorite control is a **third distinct sibling button** in the picker row. It
stops the event, and no favorites path calls `selectExercise`, `applySwap`, `applyReviewResolution` or
`addTemplateExercise`. Verified live: tapping it added **0** exercises and left the picker open.

**One selection path across all four modes.** Shortcut rows are built by the same `pickerRowHtml`, so
selecting one runs the same mode-specific action. Verified live: from the Favorites section, an **add**
mode pick added the exercise with correct custom identity, and a **swap** mode pick *swapped* — count
stayed 1 and the `workout_exercises` row id was preserved.

**Information architecture.** Shortcuts render only while the query is empty; typing hands the list to
search results. Verified live (13 result rows, no shortcut sections; restored on clearing).

**Performance.** Train bootstrap issues **0** prefs requests and both caches start `null`. Shortcuts
load once on first picker open; a **reopen costs 0 requests**. Optimistic toggle with rollback, a
per-exercise in-flight lock, and a conflict-safe upsert.

**Mobile.** At 320 / 390 / 430 the picker sheet showed **no overflow anywhere** (0 offending elements),
favorite targets 44×54, rows 54px, both shortcut headings present. These are constrained-element
measurements: **`resize_window` still reports success while `innerWidth` stays 1440**, so no true
narrow-viewport or device validation was performed. No iPhone or Android validation.

**Deliberately not built:** frequency ranking, "most used", popularity, trending, cross-user aggregate,
AI ordering, exercise reordering. Favorites do **not** influence substitution or search ranking —
`exercise-substitution.js` and `exercise-filters.js` contain no reference to preference at all.

**Tests.** `exercise-prefs.test.js` (27) and `exercise-prefs-ui.test.js` (35, including a regression
pinning the `onConflict` column pairs the DB constraints must carry).

**Phase 4.3.5 remains OPEN — VALIDATION DEBT.**

---

## 2026-08-27 — Phase 4.3.6 CLOSED — Programs, Routines & Train Architecture

**Documentation-only closure.** All implementation and production validation were completed before this
record; nothing was built, migrated or changed to close the phase.

**Delivered and production-validated:**

- **Training-content architecture (A–G).** One canonical Routine entity evolved additively from
  `workout_templates`, with the shared `routine-core.js` exercise contract. Program execution converged
  onto canonical Routines through `program_routines` — **0 runtime reads of `program_workouts`**, which
  remain intact as frozen rollback data. Train exposes Today · Workouts · Programs inside the existing
  four-destination navigation (owner decision O5). History converts to **private draft** Routines only,
  and Routine authoring runs Draft → Edit → Preview → Publish → Unpublish.
- **Entitlement (L).** One access model over `purchases`, with `entitlement-core.js` as the client
  resolver and matching RLS as defence in depth beneath it. No `subscriptions` table, no grants table.
- **CP8c production validation.** 47/47 prescription parity, live `routine_in_use` refusal, unentitled
  reads returning zero rows by exact id, and zero data drift.
- **4.3.6H — Exercise detail surface** (`85a2b6d`). Read-only surface over catalog metadata carried
  since 4.2.1E; canonical / custom / legacy with **no identity guessing**.
- **4.3.6I — Deterministic substitution engine** (`0549202`). Muscle-group and tracking-class hard
  gates, tiered and explainable, session-scoped swaps that never mutate a platform Routine. **This is
  the engine Coach must call at 4.7.5** — that dependency is now satisfied.
- **4.3.6J — Exercise favorites & recents** (`36fdd99`). Explicit favorites keyed by stable identity in
  `user_exercise_favorites`; recents derived from workout history and stored nowhere.

**No required 4.3.6 item remains open.** **4.3.6K** was never a build item: Home Strength Program and
Full Gym Strength Program are protected planned *concepts* under §11 and are unaffected by closure.

**Phase 4.3.5 remains OPEN — VALIDATION DEBT.** Closing 4.3.6 neither closes nor weakens it. The
outstanding **4.3.5F instrumented Android navigation measurement** is an independent hardware-access
dependency, and the measurement-integrity condition continues to bind later work.

**Phase 4.3.7 has NOT started.**

**One engineering rule was promoted out of this phase.** The 4.3.6J production failure — a partial
unique index that PostgREST's `ON CONFLICT` could not resolve, returning `42P10` on every insert — is
now a build rule in CLAUDE.md §9 rather than only a debugging symptom.

---

## 2026-08-27 — Phase 4.3.7D/E/F (+ partial 4.3.7A) — deterministic personalized starting value

**Phase 4.3.7 is NOT closed by this record.** It ships the value engine and its surfaces; **4.3.7B,
4.3.7C and 4.3.7G remain NOT STARTED**, and 4.3.7A is only partially delivered. The canonical phase
scope is materially larger than what was implemented here, and the gap is recorded in `docs/ROADMAP.md`
rather than silently narrowed.

**Onboarding data audit (production, 12 profiles).** 10 of 12 have `onboarding_complete = true` and a
complete set of goal · training_days · activity_level · height · weight · age · gender · timeline ·
targets · split; 8 of 10 also have body fat and goal weight; 2 rows are pre-onboarding legacy with no
goal and no targets. Only 1 profile has an `active_program`. Goal distribution: recomp 5, fatloss 3,
muscle 2. **No column existed for training experience or equipment access** — the two 4.3.7A inputs
with a real recommendation use — so they were added rather than inferred.

**Migration `phase_437a_profile_training_context`.** Two nullable `text` columns on `public.profiles`:
`training_experience` (beginner|intermediate|advanced) and `gym_access`
(full_gym|home_basic|bodyweight), each with a CHECK that **accepts NULL**. No default, no backfill, RLS
untouched — all 12 existing rows stayed NULL, and NULL is read as *no signal*, never as a mismatch.
Rollback is a plain `DROP COLUMN` and removes nothing that existed before the phase.

**`personalization-core.js` — one pure engine, no AI.** DOM-free, fetch-free, Supabase-free,
clock-free, randomness-free (asserted by test). `derivePersonalizedStart(profile, context)` returns
status · goal · nutrition · training · focus · warnings · missing, with **stable reason codes**
(`goal_match`, `goal_partial_match`, `training_days_match`, `training_days_close`, `experience_match`,
`equipment_match`, `only_option`, `catalog_order`). Ranking logic never composes a sentence; one static
copy table maps codes to words so onboarding, Home and Train cannot drift into three explanations of
the same decision.

**It computes no nutrition math — deliberately.** BMR/TDEE/macro math already exists in three places
(`calculator.html`, `onboarding.html`, `profile.html`'s recalc) and the latter two have **already
drifted** (carb derivation differs: `fatCals` vs `fatG * 9`). A fourth implementation would worsen
that, so the engine **reads** `target_calories` · `protein_target` · `maintenance_calories` as
persisted and reports them. Deficit/surplus restates the relationship between two stored numbers; it
does not recompute one. **No user's targets changed in this phase**, and a test pins that the two new
inputs never enter either calculation path.

**Recommendation model — strictly lexicographic, not weighted.** goal rank → training-day delta (nulls
last) → experience fit → equipment fit → `sort_order` → slug. Because each tier is compared only when
every earlier tier ties, "a goal mismatch can never win on schedule alone" is *structural* rather than
a matter of weight tuning. Tri-state fits mean an unreadable metadata value is neutral, never penalised.

**Recomp policy (owner-approved).** No catalog Program declares `goal = 'recomp'`, yet 5 of 10
onboarded users chose it. Recomp resolves to **muscle first, fat loss second**, emitting
`goal_partial_match` — never `goal_match`.

**No false precision.** A reason code is emitted only when its input exists **and actually separated
the field**. Every published Program is `equipment_summary = 'Any Setup'`, so equipment discriminates
nothing today and therefore never claims to — verified by a test that also proves the code *does*
appear once the catalog makes equipment meaningful. `programs.difficulty` is free display text
("Beginner – Intermediate", en dash included) and is resolved through an **exact** normalized lookup;
an unrecognised string is no signal rather than a silent mismatch.

**Recommendation is not access, and never enrolment.** Ranking never reads purchases or entitlement;
`accessible` is stamped afterwards from a caller-supplied list, and omitting it yields `null`
("not evaluated") rather than asserting no access. Home and Train deliberately pass **no**
`accessibleSlugs` and fetch **no** purchases to recommend. Tests assert no recommendation renderer
contains `user_programs` or any `.insert/.upsert/.update/.delete`.

**4.3.7F delivered as a derived read model, not a store.** `buildPersonalContext` normalizes explicit
user facts plus the derived plan into the shape Coach (4.4.3) will read. **No personalization table was
created.** Goal, targets and training days keep exactly one source of truth, so a profile edit
re-derives the plan on the next read and a stale recommendation is structurally impossible — pinned by
a test that mutates a profile and re-derives.

**Surfaces.** Onboarding step 3 became "Training & Activity" (still 5 steps, no added friction) and
gained both optional inputs, where "Prefer not to say" persists as NULL. Step 5 became the 4.3.7E value
reveal: recommended Program with reason chips and catalog facts, above the schedule and nutrition
blocks. Home shows **one line** inside the existing Today card, in the `open` and `choose` states only —
a user with a programmed session sees Home exactly as before, and Calories + Protein remains the
default snapshot (test-pinned). Train's Today pane suggests only when the pre-existing active-program
path found nothing; that path is unchanged and now merely *reports* whether it rendered.
`profile.html` can edit both new fields, so no one redoes onboarding to get a fitting recommendation.

**Failure and performance discipline.** The catalog warm in onboarding is fire-and-forget with a catch
and is never awaited on the auth gate; the save path contains no reference to personalization, so a
catalog failure cannot delay or block onboarding, and `onboarding_complete` semantics are unchanged.
Home adds **zero** requests — it reads `pcCached()` synchronously, already warmed by
`pgLoadAccessiblePrograms`. Train reads the session cache first and fetches the catalog only if absent,
and deliberately skips the purchases request it would have needed to evaluate access.

**Tests.** `personalization-core.test.js` (47) and `personalization-ui.test.js` (27).
`npm run verify` exits 0: 2303 tests, 2289 pass, 0 fail, 14 skipped; nutrition evaluation
100% (286/286) with false-confidence 0% (0/31); food 100% (116/116) and exercise 100% (188/188) strict
benchmarks unchanged.

**4.3.5 remains OPEN — VALIDATION DEBT** on the 4.3.5F instrumented Android navigation measurement.
This phase added one hero line and one Train card and did not restructure the app shell or navigation.
**4.3.8, 4.4 and 4.5 are NOT STARTED**; no paywall, tutorial, coachmark or LLM path was built.

---

## 2026-08-28 — Phase 4.3.7B/C — onboarding before account creation

**Phase 4.3.7 is NOT closed by this record.** B and C are delivered; **4.3.7G remains NOT STARTED** and
4.3.7A remains partial by owner deferral. Remaining canonical scope is stated at the end.

**Owner decisions (2026-08-27/28).** `sessionStorage` for the anonymous draft; a narrowly scoped
anonymous read of published Program metadata; both new-prospect landing CTAs rerouted; the full value
reveal shown before signup; email confirmation stays OFF; the 4.3.7A remainder deferred.

**Two stop conditions were tested against production rather than reasoned about.**
`sessionStorage` survival across the real OAuth navigation was measured — a marker written on
`musclemotivation.fit`, the same tab navigated to `accounts.google.com` and back, value intact after 45s
across two cross-origin hops and a `location.replace` redirect; probe removed. And the calculator did not
need duplicating: anonymous mode runs **on `onboarding.html` itself**, calling the same
`calcBMR`/`calcTDEE`/`calcMacros`/`getSplit`, so nothing was extracted or re-implemented and **no user's
target math changed** — pinned by verbatim assertions on all thirteen computational expressions.

**B1 (`fd40506`) — draft module, anon policy, anonymous mode with no entry point.** Shipped deliberately
unreachable so it was production-testable without exposing anyone. `onboarding-draft.js` is pure:
DOM-free, network-free, clock-free (time injected, never read). It holds **raw answers only** — targets,
macros, splits and the recommendation are recomputed every time, so a stale derivation cannot exist and
`profiles` stays the single durable store. `0` and `false` are answers, not emptiness, so
`training_days = 0` is written rather than swallowed by a falsy check.

Migration `phase_437b_programs_anon_published_read`: a `to anon` SELECT policy on published `programs`.
The two `authenticated` policies are untouched. **Recorded honestly:** RLS is row-level, so all 16 columns
of a published row are exposed — all audited as catalog metadata, and `store.html` already publishes the
names, descriptions and prices. The unpublished exclusion could **not** be empirically proven: no draft
Program exists to test against, and no production test data was created. Re-verify when publishing
creates one.

**B2 (`1a0bb8f`) — the claim.** Strictly ordered and fail-stop: fields → completion flag → read-back →
clear draft. Every abort leaves the draft intact and `onboarding_complete` false, a direction the existing
guards make recoverable. An empty patch aborts rather than marking complete, so a refused merge can never
flip the flag on a plan that was never written. `computePlan()` was extracted from `calculateAndShow` as a
pure move so the wizard and the claim share one derivation.

**Existing users are protected by two independent gates**, both tested in isolation: the resolver routes a
completed user to `DISCARD_EXIT` and never into a claim, and `mergeIntoProfile` returns an empty patch for
a completed profile even when called directly.

**Proven live, not argued.** A complete, valid draft was planted on a **completed** production account
with answers deliberately conflicting on **all eleven fields** (goal `muscle` vs real `recomp`, 6 days vs
3, age 21 vs 24, female vs male, 120lb vs 211lb, a sentinel name). Navigating to `/onboarding.html`
redirected to the dashboard, cleared the draft, and **did not write the profile at all** — `updated_at`
remained `2026-08-12`, predating the entire phase. The same discard via `auth.html` behaved identically.
Anon REST reads with no session returned 3 published programs and **zero** rows from `program_workouts`,
`program_routines`, `workout_templates`, `purchases`, `user_programs` and `profiles`.

**B3 (`3d58389`) — entry point.** Hero "Build My Free Fitness Plan" and "Create Free Account" now enter
anonymous onboarding. All four sign-in CTAs unchanged; `calculator.html` **not modified** and still
reachable from its own section and the footer. Anonymous onboarding was owner-validated as passing before
this merged.

**C (`2730808`) — redirect and PWA re-proof.** A redirect model — world = `{session, complete, draft}` —
walks seven worlds × seven entry points to termination. No cycles; no walk exceeds three redirects; all
twelve states of the 4.3.7C matrix covered. The model proves the **rules** are loop-free and explicitly
does not claim to prove the pages implement them.

**No service-worker change was needed and none was made.** `manifest.webmanifest`, `sw.js`,
`sw-policy.js`, `sw-register.js` and `sw-runtime.js` are byte-identical to `50c83ca` across B1–B3;
`start_url` stays `/app.html`, `scope` `/`, `CACHE_VERSION` 5. Confirmed live: the only cache is
`mm-static-v5`, unchanged, and **zero HTML pages are cached anywhere** — the invariant that makes
`start_url` resolve against a live session rather than a cached shell, and the reason this checkpoint was
re-assertion rather than redesign.

`onboarding.html` is now the **one** page that does not call `requireAuth()`, because "no session" became
a supported state; it compensates with an explicit, total state resolution. All seven other protected
pages still call it and every onboarding guard is still negative.

**Two hollow assertions were found and fixed during the phase**, both of the same class as the 4.3.7
32.5px tap-target defect — green suite, empty guarantee. A B1 test asserting "exactly one `clearDraft`"
was updated to the B2 contract rather than weakened, and a static-allowlist test that defaulted to `[]`
on a missing export (and so would have passed vacuously on a rename) now asserts the list is real first.

**Tests.** `onboarding-draft.test.js` (35), `anonymous-onboarding.test.js` (27),
`onboarding-claim.test.js` (23), `auth-redirect-hardening.test.js` (21). `npm run verify` exits 0 —
2412 tests, 2398 pass, 0 fail, 14 skipped.

**No schema beyond the one policy.** No table, no column, no second source of truth. Rollback is
revert-the-commits plus an optional `drop policy`, and deletes no user data.

**Remaining canonical 4.3.7 scope — the phase stays OPEN:**
- **4.3.7G — funnel instrumentation. NOT STARTED.** No analytics sink exists anywhere in the repo; it
  needs its own design and was explicitly excluded from this checkpoint.
- **4.3.7A — partial.** `profiles.timeline` satisfies rate-of-progress. Preferences, lifestyle
  constraints and nutrition preferences remain deferred by owner decision until a consumer exists (4.4),
  and are to be served through the 4.3.7F context layer rather than speculative columns.
- **iOS standalone-PWA OAuth — unmeasured.** No iOS device in the working environment. It degrades to
  re-answering rather than data loss, and PWA users already hold accounts, but the state is unobserved
  and is not claimed.
- **Mobile viewport validation — tooling-blocked.** `resize_window` is pinned at 1440px, so wrapping and
  geometry were measured by constraining containers; media queries were not exercised.

**4.3.5 remains OPEN — VALIDATION DEBT** on the instrumented Android navigation measurement. This phase
added no app-shell or navigation restructuring. **4.3.8, 4.4 and 4.5 are NOT STARTED.**

Also recorded this day against 4.3.6's protected content scope (which does not reopen 4.3.6):
**4.3.6K.1** recommendation catalog coverage and **4.3.6K.2** ranked shortlist recommendation UI.

---

## 2026-08-30 — Phase 4.3.7G — funnel event instrumentation

**Phase 4.3.7 is NOT closed by this record.** All of A–G are now delivered or explicitly deferred, and
the phase is marked **READY FOR FINAL CLOSURE REVIEW** pending Effi's sign-off and the validation debt
recorded below. Nothing here self-closes it.

**Owner decisions (2026-08-29).** The eight-event set; an append-only `funnel_events` table; explicit
ratification of the 4.3.7A deferral; iOS standalone OAuth carried as validation debt; 180-day retention
intent without purge machinery; `detail` allowlisted **per event** in both client validation and RLS.

**A table rather than logs — decided on evidence.** The obvious move was to copy `api/client-error.js`
(4.3.5J), which writes one line to stdout and needs no storage at all. It cannot work here: Vercel
runtime logs are a ~24-hour window **scoped per deployment**, and every push mints a new deployment and
resets the view — verified by querying the live production deployment, which returned no logs. Grepping
logs is right for errors, where you look within hours of a break. A funnel is an aggregate over days and
across deployments. The precedent's privacy discipline still transferred wholesale.

**G1 (`342ae70`) — vocabulary and sink, loaded by nothing.** `analytics-core.js` is pure apart from a
thin storage/send layer: randomness injected, no clock, no timers, no batching. Migration
`phase_437g_funnel_events` creates an append-only table carrying an enum event, an opaque ephemeral
funnel id, a coarse route, ONE categorical detail and a schema version. **There is no `user_id` and no
profile data by construction** — the funnel measures counts, not people, so identity is unnecessary
rather than merely scrubbed.

Security follows `public.leads`, this repo's established shape for "anyone may write a narrow validated
row and nobody may read it back": INSERT only to `anon`/`authenticated`, and **no SELECT, UPDATE or
DELETE policy**. The `detail` allowlist is **per event and enforced twice** — the client copy for
correctness, the `WITH CHECK` as the boundary that holds when the client is wrong or bypassed.

**G2 (`9ae1144`) — eight call sites.** `index.html`, `onboarding.html`, `auth.html` only; no protected
page instrumented, `calculator.html` untouched. Every call site goes through a guarded `mmFunnel()`,
nothing is awaited, `emit` returns a boolean rather than a promise a caller could await, and **no emit
is spliced between the claim's field write and its confirmation** — the B2 ordering is the safety
property and telemetry stays out of it. Completion is emitted BEFORE the funnel id is cleared, or the
event would mint a fresh id and detach from the funnel it completes.

**Already-onboarded users are excluded from the funnel entirely.** Both onboarding exit paths emit
nothing and clear the funnel id, so a returning customer cannot inflate acquisition metrics. Sign-in is
never counted as signup, and a resume is not a start.

**G3 — production validation.** Exercised against the live table, then cleaned up:

- one real event through the shipped path landed correctly (`route=landing`, `detail=hero`,
  `schema_version=1`); three invalid emits were refused **client-side** and never became requests
- from a **real browser** with the publishable key: `SELECT` returned **0 rows** (including for its own
  just-written row), `INSERT` of an invented event was rejected `401` with the RLS message, and `PATCH`
  and `DELETE` returned 204 having affected nothing — confirmed by re-reading the row, whose `detail`
  was still `hero` and not `tampered`, and which still existed
- dedupe verified live: a repeat was suppressed, a different detail on the same event was allowed, and
  step events deduped per step
- **a completed user carrying a draft and a funnel id wrote ZERO rows** and had draft, funnel id and
  dedupe set all cleared
- the four synthetic probe rows were deleted afterwards, leaving the table empty so real funnel data is
  not polluted from day one

**Known imprecision, recorded rather than hidden.** Google signup is attributed by elimination:
`signInWithOAuth` navigates away before `auth.html` can observe completion, and threading a marker
through `redirectTo` would mean changing a URL that must stay in Supabase's allow-list. It
over-attributes to `google` when an existing incomplete account signs in with a draft present; it cannot
under-count and never mislabels email. **This is not exactly-once analytics** — dedupe is per funnel id
in `sessionStorage`, multiple tabs are separate funnels, and there are no retries, so a dropped event
undercounts.

**4.3.7A deferral ratified.** Three enumerated inputs — training preferences, lifestyle constraints,
nutrition preferences — are not collected and do not block closure. *Intended rate of progress* was
already satisfied by `profiles.timeline`. The three deferred have no consumer, and collecting them would
violate 4.3.7A's own governing clause, "Collect only what has a product use". Recorded explicitly in
`docs/ROADMAP.md` so a later reader cannot mistake PARTIAL for COMPLETE; when 4.4 Coach needs them the
minimum model is one nullable `jsonb` column surfaced through the 4.3.7F context layer.

**Tests.** `analytics-core.test.js` (24), `funnel-wiring.test.js` (21). `npm run verify` exits 0 —
2457 tests, 2443 pass, 0 fail, 14 skipped.

**Four brittle assertions were repaired across this phase family**, all the same class as the earlier
32.5px tap-target defect — a green suite guaranteeing nothing. Two in B/C, and two more here: a
landing-CTA test that matched a whole anchor tag and broke when an attribute was added, and a claim
fail-stop test whose 120-character window a new log line overflowed. Each was fixed to assert the
property rather than the formatting. The recurrence is worth noting as a pattern in this codebase, not
as bad luck.

**Outstanding validation debt (not unbuilt scope):** iOS standalone-PWA OAuth is unverified — one
physical-iPhone check closes it; and mobile media queries were not exercised because the viewport tool
is pinned at 1440px.

**4.3.5 remains OPEN — VALIDATION DEBT.** **4.3.8, 4.4 and 4.5 are NOT STARTED** — no Coach, paywall,
Stripe or subscription analytics were added. **4.3.6K.1/K.2 remain recorded, unscheduled Program
content.**

---

## 2026-08-31 — Phase 4.3.7 CLOSED — Personalized Onboarding & Value Engine

**Documentation-only closure.** All implementation and production validation were completed before this
record; nothing was built, migrated or changed to close the phase.

| Field | Value |
|---|---|
| **Closed** | 2026-08-31 |
| **Status** | COMPLETE — with validation debt carried forward (§10.11) |
| **Closing SHA** | `f564795` — *docs(roadmap): record Phase 4.3.7G and ratify the 4.3.7A deferral* (PR #51) |
| **Span** | 2026-08-27 (`989ab89`, 4.3.7D/E/F) → 2026-08-31 |
| **PRs** | #42, #43, #44, #45, #46, #47, #48, #49, #50, #51 |

**Major shipped scope**

- **4.3.7D/E/F — deterministic value engine** (`989ab89`, `50c83ca`). `personalization-core.js`: pure,
  DOM-free, network-free, clock-free, **no model call anywhere**. It computes **no nutrition math** —
  targets are read from what `profiles` already stores, so no user's targets changed. Ranking is
  strictly lexicographic (goal → training-day fit → experience → equipment → sort_order → slug), so "a
  goal mismatch cannot win on schedule alone" is structural rather than weight-tuned. Reason codes fire
  only when the input exists **and discriminated**. 4.3.7F shipped as a **derived read model over
  `profiles`**, not a second store.
- **4.3.7B — onboarding before account creation** (`fd40506`, `1a0bb8f`, `3d58389`). A temporary,
  versioned, TTL'd `sessionStorage` draft holding **raw answers only**, claimed into the profile the
  signup trigger already created by a strictly ordered, fail-stop sequence: fields → completion flag →
  read-back → clear draft. Every abort leaves the draft intact and `onboarding_complete` false, a
  direction the existing route guards make recoverable.
- **4.3.7C — auth/redirect hardening** (`2730808`). Seven worlds × seven entry points walked to
  termination; all twelve states of the proof matrix covered; no cycles; no walk over three redirects.
  **No service-worker or manifest change was required or made.**
- **4.3.7G — funnel instrumentation** (`342ae70`, `9ae1144`). Eight events through `analytics-core.js`
  into an append-only, **write-only** `funnel_events` table carrying **no user id and no profile data**.
- **4.3.7A — partial, owner-ratified.** Height · weight · body-fat % · goal · activity level · training
  days · **experience** · **gym access** collected; *rate of progress* already satisfied by
  `profiles.timeline`.

**Deferred-out scope**

- **4.3.7A: training preferences · lifestyle constraints · nutrition preferences.** Owner-ratified
  2026-08-30. They have **no current consumer**, and collecting them would violate 4.3.7A's own
  governing clause — *"Collect only what has a product use"*. **Not cancelled:** when 4.4 Coach needs
  them, the minimum model is one nullable `jsonb` column surfaced through the 4.3.7F context layer, not
  three speculative typed columns. Recorded explicitly in `docs/ROADMAP.md` so a later reader cannot
  mistake PARTIAL for COMPLETE.

**Exit-criterion result**

> *A new person can enter Muscle Motivation, answer relevant questions, create an account, and receive a
> coherent personalized starting plan.* — **MET.** Owner-validated in production: anonymous onboarding
> passes end to end, and the personalized reveal precedes account creation.

**Evidence that closure rests on**

- A hostile draft conflicting on **all eleven fields** was planted on a **completed** production account;
  the profile was **not written at all** (`updated_at` unchanged, predating the phase) and the draft was
  discarded unmerged. The same via `auth.html`.
- The engine replayed over **all 12 real production profiles**: zero crashes, **zero target drift** —
  every calorie and protein value byte-identical to what is stored.
- Anon reads return the 3 published Programs and **zero rows** from every protected table.
- `funnel_events` proven **write-only from a real browser**: `SELECT` returns 0 rows even for its own
  just-written row; `PATCH`/`DELETE` return 204 having affected nothing, confirmed by re-reading the row.
- A completed user reaching onboarding writes **zero funnel rows**.

**Carried past closure — see §10.11**

- **iOS standalone-PWA OAuth — UNVERIFIED.** Degrades to re-answering, never data loss. One
  physical-iPhone pass closes it.
- **Real responsive media-query validation at 320 / 390 / 430 — UNVERIFIED.** Viewport tooling pinned at
  1440px; layout was measured by constraining containers, which does not exercise media queries.
- **Google signup attribution — analytics precision debt, not a closure blocker.** By-elimination
  attribution can over-attribute in one rare case; it cannot under-count and never mislabels email.

**Phase 4.3.5 remains OPEN — VALIDATION DEBT.** Closing 4.3.7 neither closes nor weakens it. The
outstanding **4.3.5F instrumented Android navigation measurement** is an independent hardware-access
dependency (§10.8), and the measurement-integrity condition continues to bind later work. 4.3.7 added
one hero line, one Train card and one onboarding mode; it did not restructure the app shell or
navigation.

**Phase 4.3.8 has NOT started.** **4.4 and 4.5 have NOT started** — no tour, coachmarks, Coach, paywall,
Stripe or subscription analytics were added. **4.3.6K.1/K.2** remain recorded, unscheduled, protected
Program content.

**One engineering observation promoted out of this phase.** Four brittle assertions were found and
repaired across 4.3.7 — tests matching *formatting* rather than the *property*, staying green while
guaranteeing nothing. They are the same class as the 32.5px Home tap-target defect that shipped in #42
under a green suite. The recurrence is a pattern in this codebase, not bad luck, and is worth a
dedicated review pass over older suites.

---

## 2026-09-02 — Roadmap optimization — pre-launch critical path reordered

**Decision record, not a phase closure.** No phase closed, opened, or changed status. No code, schema,
migration, production data, or Program content changed. Documentation-only, from base SHA `95b6477`,
approved by Effi on 2026-09-02.

### What changed

| Before | After |
|---|---|
| `4.3.5 → 4.3.6 → 4.3.7 → 4.3.8 → 4.4 → 4.5` | `4.4 → 4.5-I → 4.3.8 → 4.5-A` |

1. **4.3.8 moved** from first to last-before-activation.
2. **4.5 split** into **4.5-I** (builds and proves the whole monetization and customer-entry system with
   flags off, including enforcement, routing, analytics, owner access, and a migration dry run) and
   **4.5-A** (execute · enable · smoke · monitor · roll back). No construction occurs in 4.5-A.
3. **Phase 4.3.9 created** to schedule protected Program content that had no owner — **4.3.9-L**
   launch-blocking, **4.3.9-X** post-launch.
4. **4.5.14–4.5.18 added:** legal and policy surfaces · commercial limits review · rollback and kill
   switch · Food Intelligence launch certification · durable commercial product model.
5. **Unowned debt assigned:** §10.9 → 4.5.18 · §10.10 → 4.5.12 · new §10.12 (`profiles.tier`) → 4.5.12 ·
   the brittle-test review promoted out of 4.3.7 → 4.5.12.
6. **§10.13 created** — validation debt VD-A…VD-F may run parallel to construction but each needs an
   explicit disposition before 4.5-A can close.
7. **Gesture dependency corrected** — 5.0.3 and 5.0.4 now open Phase 4.8, since 4.8.12 and 4.9.2 consume
   them. Phase 5.0 does not move.
8. **§12.7 added** — a phase preflight must prove a phase should be built now before planning how.
9. **4.4 scope discipline and a real-user pilot** recorded; Coach stays launch-blocking.

Phase numbers were **not** renumbered — they are stable identities, so every cross-reference in this
append-only file remains valid.

### Why

4.3.8 was scheduled before the two phases that determine what it teaches. 4.4 adds a persistent Coach
launcher and activates the reserved fifth `app-nav.js` destination (4.4.8) and makes Coach Insight real
(4.4.10); 4.5-I creates the final entitlement, trial, paywall, routing and analytics model. First-run's
anchors, eligibility, routing and copy all depend on both.

### Rework prevented

| Move | Prevented |
|---|---|
| 4.3.8 after 4.5-I | A second version of the first-run experience — nav anchors invalidated by 4.4.8, the Home step by 4.4.10, and eligibility, routing, copy and analytics by 4.5.3/4.5.5/4.5.7 |
| 4.5 split | Legal and marketing content blocking engineering; enforcement unable to be proven without committing to a launch date |
| 4.3.9 scheduled | Charging for a personalization product whose catalog cannot answer a question onboarding asks; two protected commitments expiring unowned |
| §10.9 → 4.5.18 | Discovering mid-content-phase that a new Program cannot be sold without a schema migration |
| 5.0.3/5.0.4 into 4.8 | A private gesture-conflict/accessibility implementation in 4.8.12 that 4.9.2 or the later shared interaction layer would otherwise duplicate or absorb. 4.8.12 still owns long-press reorder and 5.0.1 still owns swipe; only conflict arbitration and accessible alternatives are shared |
| 4.5.17 added | Mistaking correctness on a known corpus for real-world coverage |

### Evidence

- All three published Programs are `equipment_summary = 'Any Setup'`, and Glute Builder is the only
  `All Levels` Program — so equipment discriminates nothing and Glute Builder wins the experience
  tie-break for any advanced muscle-goal user. The 4.3.6K.1 diagnosis is still live in production.
- Three coupled hard-coded product lists exist: the `purchases.product` CHECK enum, the per-slug map in
  `api/create-checkout-session.js`, and per-slug environment variables.
- `purchases.status` admits `active`, `canceled`, `refunded`, `past_due` only — it **cannot represent
  `trialing`**, so 4.5.5 needs a schema change.
- `profiles.tier` has no access-control reader anywhere in the application.
- `/api/ai-food-parse` free-text → items is out of evaluation scope (`nutrition-evaluation/README.md`), so
  the headline nutrition feature carries no coverage measurement.
- Terms of Service, Privacy Policy and a refund/cancellation policy appeared nowhere in the roadmap.
- `npm run verify` green on `95b6477`: 2457 tests (2443 pass, 0 fail, 14 skipped) · evaluation 288 cases,
  286 scored, 100%, false-confidence 0% · food benchmark 121 cases, 116 scored, 100% · exercise 188/188.

### Voice

Canonical **5.4.7 Voice Food Logging remains one post-launch capability** and was **not** split. An earlier
proposal for a pre-launch stage was withdrawn as scope invention: launch-time speech-to-log is already
served by OS keyboard dictation into the existing Quick Log input, editable before logging. No Muscle
Motivation microphone, audio recorder, browser Speech API integration or server-side transcription is
permitted pre-launch. We own interpretation of the text; Apple and Android own transcription. 4.5.17
certifies dictation-style *text*.

### Factual status corrections (§12.3)

- **5.3.1 / 5.3.2 substantially shipped** — `metrics.js` over `body_fat_logs` and `measurement_logs`,
  rendered on `weight-history.html`.
- **5.4.1 / 5.4.2 shipped** — `public.user_food_favorites`; recents derived from logging history.
- **`CLAUDE.md` §10 evaluation figures refreshed** from the superseded 4.2.9 baseline (`47b9736`) to the
  committed 4.2.10b baseline (`c837e587`).
- **`CLAUDE.md` photo-logging reference** corrected from "Phase 4.9" to roadmap **5.4.8**, matching the
  retired-numbering table in the same document.

### Protected-commitment preservation

All 77 commitments in `docs/ROADMAP.md` §11 were individually audited: **77 of 77 accounted for · 0
cancelled · 0 silently reassigned.** The unchanged 70 remain exactly where §11 already records them and
are not restated here. **Seven changed placements:**

| Commitment | From | To | Launch | Reason |
|---|---|---|---|---|
| accessible alternatives to every gesture | 5.0.4 | 5.0.4, delivered in the 4.8 opening checkpoint | Post | 4.8.12 and 4.9.2 consume it |
| exercise reordering | 4.8.12 | 4.8.12, consuming that checkpoint | Post | Owner must precede consumers |
| restaurant / composed-dish coverage | 5.4.11 | Split — common launch language to 4.5.17; comprehensive stays 5.4.11 | Pre / Post | Common cases cannot wait for the long tail |
| recommendation catalog coverage (4.3.6K.1) | unscheduled | **4.3.9-L** | **Pre** | Protected but unowned; closes a live coverage failure |
| ranked shortlist UI (4.3.6K.2) | unscheduled | **4.3.9F** | **Pre** | Needs the same catalog, and must precede 4.3.8 copy lock |
| pre-launch security review | 4.5.12 | 4.5.12, now also owning §10.10, §10.12 and the brittle-test review | **Pre** | Three unscheduled items needed one dedicated checkpoint |
| Home Strength / Full Gym Strength | 4.3.6K, unscheduled | **4.3.9X.1 / 4.3.9X.2** | Post | Catalog depth, not a coverage failure |

### Unchanged

**4.3.5 remains OPEN — VALIDATION DEBT**, including 4.3.5F and any unresolved 4.3.5-owned acceptance
criterion tracked in §10.13 — including VD-C unless its canonical acceptance criteria are demonstrably
satisfied. This decision neither closes nor weakens 4.3.5. 4.3.6 and 4.3.7 remain closed, and all 4.3.7
functionality is untouched. **4.3.8, 4.3.9, 4.4 and 4.5 have NOT started** — no tour, Coach, paywall,
Stripe, Program content or voice work was built.

---

## 2026-10-04 — Phase 4.3.9B checkpoint record — frequency Routines and the CP4e definition

**Status: Phase 4.3.9B OPEN — in progress. This is a checkpoint record, not a phase closure.** It exists
so the CP4d → CP4e decisions no longer depend on conversation history. Earlier 4.3.9B checkpoints are
evidenced by their own commits, migrations and tests — for example PRs #57, #58, #63, #66, #67, #68
and #70, and the `phase_439b_cp4b_…` and `phase_439b_cp4c_…` migrations. Per-checkpoint narrative
for them is **historical detail not reconstructed** here.

### CP4d — six private frequency Routines (complete)

Production migration **`20261003000515`** (`phase_439b_cp4d_bodyweight_frequency_routines`), recorded
byte-identically in the repository by **PR #71** (squash `4e9bbfd`). It inserted six platform Routines,
all `visibility='private'`, and six Bodyweight Foundations links:

| Sort | Session key | Routine |
|---:|---|---|
| 4 | `push_core_a` | Push & Core A |
| 5 | `lower_a` | Lower Body A |
| 6 | `conditioning_core` | Conditioning & Core |
| 7 | `push_core_b` | Push & Core B |
| 8 | `lower_b` | Lower Body B |
| 9 | `mobility_recovery` | Mobility & Recovery |

Nothing was published and no schedule changed: every frequency 2–6 still runs Full Body A/B/C, and the
CP4a containment keeps the unmapped drafts off the Program page. Every prescribed exercise is in the
reviewed 38-row equipment-free pool; the 14 reviewed exclusions are never used.

### Equipment-free Swap + manual picker (complete)

**PR #72** (squash `6730dc5`), the owner-required prerequisite before CP4e. In a Bodyweight Foundations
session, Swap and the manual picker offer only equipment-free exercises: the reviewed CP4d pool AND the
catalog's Bodyweight classification, one shared rule in `exercise-filters.js`. Customs and the "+ Add" row
are hidden there, both commit paths re-check it, and if the filter module fails to load only an
equipment-free session fails closed. Other Programs, manual workouts, Routine drafts and history review
are unchanged.

### CP4e — definition (owner decisions, 2026-10-04)

**CP4e is the controlled publication of the six CP4d Routines plus activation of the 4/5/6-day
Bodyweight Foundations mapping.**

| Training days | Sessions, in order |
|---|---|
| 2 | Full Body A/B/C — unchanged; Full Body C stays reachable through the rotation |
| 3 | Full Body A/B/C — unchanged |
| 4 | `push_core_a`, `lower_a`, `push_core_b`, `lower_b` |
| 5 | `push_core_a`, `lower_a`, `conditioning_core`, `push_core_b`, `lower_b` |
| 6 | `push_core_a`, `lower_a`, `conditioning_core`, `push_core_b`, `lower_b`, `mobility_recovery` |

An earlier idea to reduce 2 days to Full Body A/B only is **superseded**; the 2-day rotation requirement
stands.

- **Two steps, in this order.** **CP4e-1:** a guarded data migration publishing exactly the six Routines,
  applied to production only on a separately approved hash. **CP4e-2:** the mapping, Routine-name display
  and tests, only after the publish is applied and verified. The mapping must never ship first, or 4–6 day
  users would hit the schedule-unavailable state.
- **Session labels.** Where the Routine is available, its own name is the display label, so a surface
  never shows "Lower A" for "Lower Body A" or a raw key such as `push_core_a`. This is no broad labeling
  refactor, and existing fallbacks stay where Routine data is genuinely unavailable.
- **Program metadata unchanged.** `recommended_days_per_week` stays **3**, and "At a Glance" keeps its
  3-day recommendation, unless implementation shows the UI presents it as a hard maximum, in which case
  that conflict comes back to the owner.
- **Exit criterion.** The 4.3.9-L Program-content integrity criterion (`docs/ROADMAP.md`, criterion B)
  applies, including day counts matching the advertised schedule and no automatic enrolment.

### CP4e-1 — publication applied and verified (2026-10-05)

Production migration **`20261005041336`** (`phase_439b_cp4e_publish_bodyweight_frequency_routines`),
applied once on the owner-approved artifact hash `bfcbb6e7…` after a FRESH read-only preflight. Its single
write changed `visibility` from `private` to `published` on exactly the six CP4d Routines; nothing else on
them changed. Platform Routines went from 57/50/7 to **57/56/1** (total/published/private); links stayed
**56**. The one remaining private platform Routine is the unrelated CP6 validation Routine.

Afterwards, the six's own fingerprint with `visibility` removed was unchanged, as were the fingerprints of
every other platform Routine and every link. The Program row, Full Body A/B/C, all nine links in order, the
equipment-free pool fingerprint and the 159-row catalog were all unchanged. Only the six carry the
transaction's write stamp. The migration is recorded byte-identically in `supabase/migrations/` with
regression tests in `bodyweight-foundations.test.js`; 68 migrations.

**State at this record:** CP4e-1 is applied and verified. **CP4e-2 has not started**: no frequency maps the
six yet, so every frequency still runs Full Body A/B/C, and the Program page still lists only A/B/C. Until
CP4e-2 ships, a published but unmapped session can still be opened by direct URL. The owner accepted this
gap temporarily for this sequencing step.

---

## 2026-10-05 — Phase 4.3.9B CP4e-2 — Bodyweight Foundations frequency activation

**Status: Phase 4.3.9B OPEN. A code checkpoint, not a phase closure.** No database change: the six
Routines were already published by CP4e-1 (`20261005041336`); their records and links are untouched.

**Mapping (`schedules.js`), exactly as approved:**

| Training days | Sessions, in order |
|---|---|
| 2 | Full Body A/B/C — unchanged; C stays reachable through the rotation |
| 3 | Full Body A/B/C — unchanged |
| 4 | Push & Core A, Lower Body A, Push & Core B, Lower Body B |
| 5 | Push & Core A, Lower Body A, Conditioning & Core, Push & Core B, Lower Body B |
| 6 | the 5-day order, then Mobility & Recovery |

The Program page, Home "Today's Plan", Train "Next up", the Completion "Next" card and progression all resolve
the same schedule. No other Program's schedule changed, and `recommended_days_per_week` stays **3**.

**Owner decisions recorded (2026-10-05):**

- **A — Routine names are authoritative.** Each session is labelled with its Routine's own name on the Program
  page and at launch (both unchanged), and now on Home (one name read), Train (reusing
  `loadProgramSession`), the Completion card (the Routine read it already makes) and History (one batched
  read per load, `pcRoutineNames` in `program-catalog.js`). `SESSION_LABELS` remains the fallback when a
  name cannot be read; it gained labels for the four keys no other Program uses, so a raw key never reaches
  the screen. `lower_a`/`lower_b` keep their shared "Lower A/B" only as that fallback. `schedules.js`
  stays a pure data module.
- **B — Direct launch stays allowed.** An entitled member may launch any readable Routine of a Program they
  own, in or out of their schedule, as with every other Program. The schedule decides what is offered and how
  progression advances; it is not an entitlement boundary. Entitlement checks are unchanged.
- **C — Fallbacks use the actual frequency.** The Completion "Next" card and progression (a stored row with no
  schedule keys) now resolve the fallback schedule from the user's `training_days` through
  `getScheduleForDays` and its existing normalization, for every Program, instead of assuming 3 days.

**Pre-existing defect fixed in passing.** `workout-complete.html` declared its Program-session helpers inside
`loadAll()`, so `renderNext()` could not reach them: its call threw a swallowed `ReferenceError` and the
card's "Focus" line never rendered. The helpers are now top-level, which is also how the Completion label reads
the Routine name without a new request.

**Not claimed:** Phase 4.3.9B's exit criteria (`docs/ROADMAP.md`, criterion B) are not asserted complete by
this record. No enrolment is created by any surface CP4e-2 touches; the first progression finish still creates
the `user_programs` row, as before.

---

## 2026-10-19 — Phase 4.3.9B CP4f record and criterion B audit

**Status: Phase 4.3.9B OPEN. A record and an audit, not a phase closure.** One criterion B item remains
unproven (below). No data or schema changed; the only code change is the At a Glance label (below).

### CP4f — Start bar clearance (complete, PR #75, squash `24749a8`)

Owner validation of the Program page on a physical iPhone 14 Plus found that the fixed Start bar could
cover the last session row. The page reserved a fixed 120px that ignored the home-indicator inset, and the
bar's 18px bottom padding put the Start button partly inside the indicator zone. The bar now adds
`env(safe-area-inset-bottom)` to its padding. The content's bottom reserve is the bar's measured height
(`--sticky-cta-h`, kept current by a `ResizeObserver`) plus 24px, with a CSS fallback of 110px plus the
inset, so it no longer depends on session count. `program-bodyweight.html` and
`program-bodyweight-page.test.js` only. No schedule, data, workout, entitlement or progression change.

### Criterion B audit (`docs/ROADMAP.md` §4.3.9-L, Program-content integrity)

Production was read (read-only SQL, project `MM1`) on 2026-10-19 and compared with the repository.

| Criterion B item | Result | Evidence |
|---|---|---|
| Complete Program metadata | Pass | `bodyweight_foundations`: published, goal `muscle`, Beginner – Intermediate, 8 weeks, 3 days recommended, `equipment_summary = 'Bodyweight'`, membership-included, not standalone, `program-bodyweight.html` |
| Complete duration and weekly schedule | Pass | 2–6 day mapping in `schedules.js`; `bodyweight-frequency-activation.test.js` |
| Every required Routine exists | Pass | 9 links in order (A/B/C at 1–3, CP4d six at 4–9); all 9 Routines platform-owned and published |
| Every Routine contains valid canonical exercises | Pass | 42 prescription slots; 0 missing references, 0 inactive, 0 name mismatches against the 159-row catalog |
| Valid prescribed sets, reps, rest and notes | Pass | 0 invalid rows (sets ≥ 1, 1 ≤ `reps_low` ≤ `reps_high`, `rest_sec` ≥ 0); timed work is `time/sec`. Four entries (Bodyweight Squat ×2, Glute Bridge ×2) carry no note by approved design (CP4c) |
| Equipment matches the promise; no unavailable equipment without substitution | Pass | Every slot is `is_bodyweight` with equipment `Bodyweight`, from the reviewed 38-row pool; Swap and the picker are equipment-free in this Program (PR #72) |
| Day counts match the advertised schedule | Pass | Mapping tests; `recommended_days_per_week` stays 3 by owner decision |
| Open, back and start-session flows | Partly evidenced | Unit and page tests; owner iPhone results below. Not yet checked with Bodyweight Foundations as the active Program |
| A user can begin and complete a representative workout | **Not proven** | Launch and progression are covered by mocked tests only. Production holds **0** workouts with `program_slug = 'bodyweight_foundations'` |
| Entitlement behaviour unchanged | Pass | `program-access.test.js`; `bodyweight-frequency-activation.test.js` |
| No automatic enrolment | Pass | Production holds **0** `user_programs` rows for the Program |
| No source Routine or Program silently mutated | Pass | Program row last updated 2026-09-20; Routines and links last updated at CP4d; last migration `20261005041336`, 68 migrations, matching `supabase/migrations/` |
| `npm run verify` green | Pass | 2966/2966 tests; nutrition eval 286/286 scored; food bench 116 pass / 0 fail; exercise bench strict pass |

### Owner device validation (iPhone 14 Plus) — as reported by the owner

**Passed, before Bodyweight Foundations was the active Program:**

- Program-page schedule at every frequency, in the approved order: 2 and 3 days Full Body A/B/C (2 days
  keeps the rotation); 4 days Push & Core A, Lower Body A, Push & Core B, Lower Body B; 5 days adds
  Conditioning & Core third; 6 days adds Mobility & Recovery last.
- Program session selection.
- Bottom-of-page content reachable; the fixed Start bar clears the home-indicator safe area (CP4f).
- Equipment-free Swap, and the equipment-free manual picker (no dumbbell results).

**Diagnosed, not a defect:** Home and Train showed Muscle Gain while the owner browsed Bodyweight
Foundations. Home and Train follow `profiles.active_program`, which was Muscle Gain; browsing a Program
does not activate it. The owner has since made Bodyweight Foundations active (confirmed read-only
2026-10-22: active, 6 training days, 0 Bodyweight workouts, no Bodyweight `user_programs` row).

**Pending, with Bodyweight Foundations active:** at 6, 5, 4, 3 and 2 days, Home and Train both reference
Bodyweight Foundations with matching session labels, the Program page shows that frequency's schedule,
changing frequency never switches the active Program, and viewing creates no workout or progression.
Then one owner-approved representative workout, started and finished.

### At a Glance copy (owner-approved 2026-10-22)

"Per week — 3 days" read as a cap for users training 4–6 days. It now reads **"Recommended — 3
days/week"**. `recommended_days_per_week` stays **3**; only the label changed (`program-bodyweight.html`
and its page tests).

**To close 4.3.9B:** the pending Bodyweight-active checks above pass on the device, then one representative
workout is started and finished and reaches the Completion card showing the correct "Next" session. That
finish creates the first Bodyweight `user_programs` row, which is the expected enrolment-on-first-finish
behaviour, not automatic enrolment. Production is then re-read to confirm it. Criterion A (recommendation
honesty) belongs to the whole 4.3.9-L track and is not assessed here.

## 2026-11-16 — Phase 4.3.9B CLOSED — Bodyweight / No-Equipment Program

**Status: CLOSED.** Every criterion B item the 2026-10-19 audit left open is now evidenced. Criterion A
(recommendation honesty) belongs to the whole 4.3.9-L track and is not assessed here.

**Owner device validation (iPhone), Bodyweight Foundations active:** at 6, 5, 4, 3 and 2 training days,
Home and Train both named Bodyweight Foundations with matching session labels, the Program page showed
that frequency's approved schedule, and changing frequency never switched the active Program — all pass.

**Representative workout:** Full Body B started from the Program and finished on 2026-11-16. Production
(read-only): the workout carries `program_slug = 'bodyweight_foundations'`, `session_key = 'full_b'`,
`completed = true`; the Completion card's "Next up: Full Body C" is correct for a 2-day schedule; the
Bodyweight `user_programs` row exists. Viewing at each frequency created no workouts.

**Programs route audit:** Profile's "Browse all programs" opened the Store, which lists only purchasable
products, so the membership-only Bodyweight Foundations was unreachable from Profile. Fixed in PR #106
(squash `c533a27`): it now opens Train's Programs pane; the Store stays on Profile as "Shop programs".

**Found during the workout, fixed:** a fixed rep target read "10–10 reps" (Dead Bug). PR #107.

**Owner decision recorded the same day:** Bodyweight Exercise Progression v1 (scope of 5.1.2) ships
before 4.4. No phase was renumbered or reordered; it is recorded as a 4.4 prerequisite.


## 2026-11-17 — 4.3.9-L six-Program coverage catalog approved (owner decision)

**Approved by the owner (2026-11-16 and 2026-11-17), recorded from the Program Catalog Plan, Revision 7:**
- six Programs inside 4.3.9-L: Home Strength, Home Fat Loss, Bodyweight Fat Loss, Advanced Muscle,
  Advanced Fat Loss and Advanced Home Strength. Each is available as an individual purchase (that Program
  only, no AI Coach membership features) and included with membership (AI Coach plus the whole Program
  library). Individual prices are TBD;
- Program IDs: `home_strength`, `home_fat_loss`, `bodyweight_fat_loss`, `advanced_muscle`,
  `advanced_fat_loss`, `advanced_home_strength`;
- 2–6-day session lists, including two schedule fixes (Home Strength 4–5 days; Advanced Fat Loss 3–6 days
  with suggested weekday layouts);
- three content changes: Mountain Climber for Forward Lunge (Bodyweight Fat Loss), Jumping Jack for
  Kettlebell Swing in Conditioning + Core (Advanced Fat Loss), and Band Chest Press for Arnold Press
  (Advanced Home Strength);
- ranking experience before schedule closeness;
- the "hold the top" note for no-load exercises in every Program;
- Bodyweight Fat Loss marked equipment-free;
- static "How to plan your week" guidance;
- home equipment eligibility kept copy-only;
- a "Ready for weights?" Completion card for Bodyweight Foundations and Bodyweight Fat Loss. Its main
  action is Update my equipment. A direct Program link may appear only after that Program has been
  migrated and made available, and only when the normal ranking would select it for that client. It
  never enrols a client, changes equipment, starts a purchase or swaps an exercise.

**Bodyweight Exercise Progression v1:** the 16-exercise terminal list and the Reverse Crunch → Lying Leg
Raise 8–12 range were confirmed.

**Roadmap placement:** Home Strength moves from 4.3.9X.1 into 4.3.9-L under the 4.3.9-X conditional
deferral rule: the 4.3.9A replay showed home-equipment users had no suitable launch Program. It is
available as an individual purchase and included with membership. No phase was renumbered or reordered, and 4.3.9X.2 (Full Gym
Strength) stays at 4.3.9-X. 4.3.9C and 4.3.9D remain open. Each Program migration still requires its own
owner approval.

## 2026-11-18 — 4.3.9-L one-time prices approved (owner decision)

**Approved by the owner (2026-11-18)**, for the six coverage-catalog Programs as individual one-time
purchases: Bodyweight Fat Loss $39; Home Strength $49; Home Fat Loss $49; Advanced Home Strength $49;
Advanced Fat Loss $59; Advanced Muscle $59. Existing Program prices are unchanged. Membership stays
$29/month and includes AI Coach plus the complete Program library. Recorded in the Program Catalog
Plan, `docs/ROADMAP.md` §4.3.9-L and `AGENTS.md` §14.

**Planning record only.** No Stripe product, price, checkout flow, purchase or access change was
created. Each Program stays `standalone_purchasable = false` until those steps are separately approved.
No phase was renumbered or reordered.

## 2026-11-25 — Free core tier, 7-day trial, and launch exercise demos (owner decisions)

**Approved by the owner (2026-11-25).**

**Commercial model.** The authenticated app is no longer paid-only. It keeps a permanent free core tier:
workout templates, workout logging, progressive-overload tracking, weight tracking, and simple food search
with manual logging. Membership ($29/month) is the primary offer: the whole Program library, AI quick log,
barcode scanning, photo logging (when built), AI Coach, and later premium features. New members get a
**7-day free trial** with full access, AI included. Standalone Program purchases stay as the secondary
option, and membership leads every acquisition surface. Reason: push the recurring membership, since a
member only needs one Program at a time.

This changes a free/paid boundary and monetization model, so it required owner approval under §12.3.
Phase 4.5 keeps its number and every requirement except the paid-only gate: 4.5.3 now gates premium
features, and 4.5.13 activates the membership/trial journey. Recorded in `docs/ROADMAP.md` §4, §4.5 and
§4.5.5, and in `AGENTS.md` §11, §14 and §19.

**5.1.6-L Launch Exercise Demos.** A starter slice of 5.1.6 Exercise media is pulled forward as a parallel
pre-launch track. Reason: workout cards show only an exercise name with sets and reps, and new users cannot
tell from that, or from How-to, which machine or movement is meant. Scope: animated demos for every
exercise in a published Program, most-used first, as a card thumbnail plus the full animation in How-to.
New gate **G7**: 5.1.6-L must cover published-Program exercises before 4.3.8's copy and walkthrough lock.
5.1.6 keeps photos, muscle diagrams, video and full-catalog coverage.

**Planning record only.** No Stripe product, trial, price, checkout, entitlement or schema change was made.
No phase was renumbered, and the locked 4.4 → 4.5-I → 4.3.8 → 4.5-A order is unchanged.

## 2026-11-25 — 7-day trial launch condition (owner decision)

**Approved by the owner (2026-11-25).** The 7-day trial is not offered publicly until AI Coach (4.4), photo
food logging (5.4.8) and the 5.1.6-L exercise demos are live. Before then a trial would unlock only the
Program library, AI quick log and barcode scanning, which is too thin to show the membership's value.
Acquisition surfaces keep "Get membership — $29/mo" until then. Recorded in `docs/ROADMAP.md` §4.5.5,
with the open dependency that 5.4.8 currently follows 4.5-A. Planning record only: nothing was built,
renumbered or reordered.

## 2026-12-02 — 4.3.9H adaptive goal Programs: direction and pilot approved (owner decision)

**Approved by the owner (2026-12-02):** (1) move toward fewer, goal-based Programs that adapt to goal,
experience, actual equipment, training frequency, workout length and individual progression, instead of
one Program per goal × experience × equipment combination; (2) pilot it with a home-equipment version of
Muscle Gain behind a feature flag, using Muscle Gain full gym as the quality baseline. Requirements,
review matrix and phases: `docs/adaptive-programs-plan.md`. Recorded in `docs/ROADMAP.md` §4.3.9-L as
4.3.9H.

**Planning record only.** Nothing was built. No production schema or data, catalog, Stripe, publishing or
retirement change was made, and each needs its own approval. All 9 existing Programs stay intact during
the pilot. No phase was renumbered or reordered.

## 2026-12-03 — 4.3.9H owner decisions D1–D7 (planning record)

**Owner decisions (2026-12-03):** equipment is individual ownership with a reference kit and four test
configurations (D1); the 80% gym-volume figure is a review trigger, not a minimum (D2); beginner rules
apply to the home variant only during the pilot, with equipment-independent experience logic (D3);
continuous personalization is recorded as an architectural requirement, not authorized (D4); the six
catalog additions need a full review package before approval (D5); validation scope, a normal paying
member test and a flag-off rollback (D6); the repeated-rotation issues are tracked as `docs/ROADMAP.md`
§10.15 (D7). Detail: `docs/adaptive-programs-plan.md`.

**Planning record only.** No production code, schema, permission, catalog, Program or Stripe change.

## 2026-12-03 — 4.3.9H phases 1–2 merged; owner decisions D8–D13

**Completed repository actions:** PR #158 merged (`c3fdcc9`) after the owner's approval in principle and a
check of every merge condition: CI `verify` green, Codex review clean with no unresolved findings, no
migration, no production data change, and no page, service worker, API route or config loading
`program-variants.js`. It adds the Muscle Gain gym baseline lock (phase 1) and the unwired engine (phase 2).

**Owner decisions (2026-12-03, second round):** Dumbbell Floor Press approved (D8); Slider Leg Curl
approved with resistance and required equipment kept separate, never equipment-free (D9); Brisk Walk and
March in Place both approved as optional finishers, Brisk Walk equipment-free (D10); four calf raises
considered (D11); exercise classification without new columns (D12); the phase 4 review package (D13).
Detail: `docs/adaptive-programs-plan.md`.

**Not done:** no catalog migration, permission, Program, Stripe or activation change. The 10-exercise
catalog batch awaits owner approval.

## 2026-12-04 — Swap suitability (§10.16) resolved; 4.3.9H phase 3 catalog approved

**Completed repository actions:** PR #162 (docs: Swap audit and proposal) merged (`794d836`) and PR #163
(one shared suitability rule for Swap and the adaptive engine, reviewed training intent with a catalog
validation gate) merged (`df00a74`), each after the owner's approval and a check of CI `verify`, a clean
Codex review and the final commit. #163 is deployed and was verified against the live 160-exercise
catalog (validation clean; every Swap list identical to the tested one; no "not a replacement"
suggestion; equipment-free sessions stay inside the 38-exercise list). §10.16 is resolved; §10.16b
(prescription intelligence) is recorded, not scheduled.

**Owner decisions (2026-12-04):** the ten catalog additions, their requirements, equipment-free
classifications and the two-leg → single-leg calf progression approved; the four suitability classes,
the ranking changes and the ten reviewed Swap lists approved; empty lists allowed where nothing is a
genuine replacement; training intent must be reviewed for every catalog addition; `reviewSlots` is a
mandatory phase 4 gate and personal-equipment filtering is required before phase 6 exposes adaptive
Programs; the Gym Visual bulk-order milestone is tracked under 5.1.6-L.

**Not done:** the 4.3.9H catalog migration is prepared (PR #161) and not applied; it needs the owner's
explicit approval. No Program, permission, Stripe or activation change.

## 2026-12-04 — 4.3.9H phase 3 released: ten home catalog exercises

**Completed repository and production actions** (owner-approved 2026-12-04, sequential release gates, none
bypassed):
1. PR #161 verified at the reviewed commit `7b44ed1` (CI `verify` green, Codex clean), marked ready and
   merged (`a9f6d43`); the production deployment was READY and the served code was confirmed.
2. The deployed code was run against the live 160-row catalog: validation clean, every Swap list identical
   to the tested one, inert until the rows exist.
3. Migration and recovery fingerprints matched the reviewed values (`47623d2b…`, `c4b7e5b5…`).
4. Production preflight FRESH at 2026-12-04 14:22:22 UTC; migration applied as `20261204142333`; the
   recorded text's sha256 equals `47623d2b…`.
5. Verified at 14:23:51 UTC: 170 rows, 56 Bodyweight, md5 `37a03cea…`; the original 160 rows
   byte-identical; the ten rows match the reviewed values field for field; 41 equipment-free ids, all
   active; Programs, Program workouts and routines byte-identical; enrolment, workout, set, PR, favorite
   and Routine counts unchanged; no dangling exercise id.
6. Deployed search, resolution, Swap (170/170 lists as tested), equipment-free filtering and the calf
   progression verified on live data; older cached code was checked against the 170-row catalog and is
   safe.

**Outstanding:** an end-to-end mobile workout and Swap UI test on a designated test account. The recovery
script stays unapplied (owner approval only). No Program, enrolment, permission, Stripe or activation
change; Phase 4 preparation starts as drafts only.

## 2026-12-05 — 4.3.9H catalog release 2 released: seven home exercises and one alias move

**Completed repository and production actions** (owner-approved 2026-12-05, ten sequential release gates,
none bypassed; record: `docs/adaptive-programs-catalog-release-2.md` §10):
1. PR #165 verified at the reviewed commit `fc254d5` (CI `verify` green, Codex clean, file fingerprints
   `15a31cae…` / `1921453…`) and merged (`42f7788`); the production deployment was READY and the served
   code confirmed; the merged code behaves as before on the 170-row catalog.
2. Production preflight exact (UTC; 170 / 56; `37a03cea…`; full-row fingerprint `4720d0db…`); migration
   applied as `20261205231336`; the recorded text's sha256 equals `15a31cae…`.
3. Verified: 177 rows, 59 Bodyweight, `5b195d9c…`, 43 equipment-free; the seven rows as reviewed; the
   alias on Dumbbell Bent-Over Row only; the other 169 rows byte-identical; Dumbbell Row changed only in
   its aliases and timestamp; production content equal to the tested replica and the test fixture.
4. Search, resolution, Swap and equipment-free filtering verified on that catalog; twelve Program,
   history and progression tables byte-identical before and after.

**Also on 2026-12-05:** the QA account's complimentary membership inserted (owner-approved, no Stripe
transaction); revision 3 programming decisions approved, the rear-delt trim priority approved, and the
calf, chest and core trade-offs accepted for the pilot.

**Outstanding:** Effi's sign-off of the 13 home workouts (phase 4 exit) and the mobile end-to-end test
on the QA account (in progress). The recovery script stays unapplied. Adaptive Programs stay disabled and
the home workouts unpublished; no Program, enrolment, permission, Stripe or spending change.

## 2026-12-05 — Mobile QA round 1 recorded; findings QA-01 to QA-12 (planning record)

Owner's mobile QA round 1 on the QA account: **complete with documented exceptions** (offline completion and
sync, and progression after deleting a workout, still unverified; not a claim that the release is bug-free).
Twelve findings recorded and classified (§10.16c, §10.17–§10.19): confirmed bugs QA-02 (Swap ranking and
wording), QA-11 (rest timer after leaving and returning) and QA-12 (offline reopen); UX improvements QA-01,
03, 04, 05, 06, 07; exploratory QA-04 intro, QA-05 behaviour part, QA-08; expansion QA-09, QA-10.
**Owner decisions:** the QA-02 fix slot approved (after the 4.3.9H phase 4 sign-off, before phase 6); the
documents-only redesign audit alongside phase 5 and the redesign coordinated with or right after phase 6,
approved in principle; preferred direction that adaptive Programs and the foundational training
experience are ready before the formal paid launch (launch implications recorded, not adopted); Programs
stay discoverable to users without access as a non-intrusive upgrade path; the Gym Visual order now waits
for the comprehensive catalog coverage audit. No phase reordered or renumbered; nothing implemented.

## 2026-12-05 — Mobile QA findings and the Training Experience Redesign recorded (planning record, superseded by the entry above)

From the owner's mobile QA on the QA account (in progress, not complete): QA-02 Swap ranking recorded as a
confirmed defect (§10.16c, reproduced in code); QA-01, QA-03, QA-04 and QA-05 recorded as the Training
Experience Redesign (§10.17), classified as UX improvements and exploratory ideas, with proposed
placements awaiting the owner's review; added to the protected commitments; cross-referenced from 4.3.8C,
4.3.8G, 4.3.9H phase 6 and 4.9.6. Nothing implemented or authorized; no phase reordered or renumbered.

## 2026-12-06 — Critical path extended; QA placements approved (owner decisions)

PR #167 reviewed at `1ad7b74` and the roadmap direction approved with refinements:
- **Critical path extended (owner-approved):** `4.4 → 4.3.9H (phases 4–8) → Training Experience Redesign →
  offline workout reliability → 4.5-I (with integrated validation) → 4.3.8 → 4.5-A`. 4.3.8's wording reflects
  the final redesigned experience; 4.4 keeps its position, coordinating its entry points with the redesign;
  exploratory and advanced personalization stays off the critical path. Phase numbers unchanged.
- **§10.17 placements approved** with conditions: QA-11 and the QA-02 wording as independent PRs (both
  authorized); QA-02 ranking and QA-10 as one movement-similarity model preserving §10.16's safeguards, with
  every new exercise given relationships and validation; TX-1 with phase 5; TX-2 with phase 6 after separate
  design approval; entitlement-based Train personalization in the redesign, usage-based later; offline audit
  with phase 5, implementation before launch; QA-07 and QA-08 remain investigations.
- **Gym Visual safeguard expanded:** requirements of every planned adaptive Program, the full catalog
  audit and release 3 before the bulk order; dependency recorded in 5.1.6-L. No spending authorized.
- **QA record corrected:** manual and automated verification distinguished; the release 2 alias and
  Close-Grip Swap checks, the Phase 3 search checks, offline completion and sync, progression after
  deletion and the page cache headers carried to round 2.

## 2026-12-17 — Correction: branch-protection scope (owner round 4 WP2)

Appended, not edited, per the append-only rule. The 2026-08-14 "Completed repository actions" entry
records a required pull request and an up-to-date-branch requirement on `main`. A read-back of the
live ruleset on 2026-12-17 ("Protect main", id `20273941`) shows only three rules: deletion,
non-fast-forward, and the required `verify` check with `strict=false`. There is no `pull_request` rule
and no bypass actors, and classic branch protection is absent. The `verify` requirement (roadmap §2.2)
stands. The other two are now a proposal pending the owner: `docs/security/github-branch-protection-plan.md`.
No ruleset was changed.

## 2026-12-18 — Branch protection applied by the owner (read back)

Appended. The owner applied the recommended rules in the GitHub UI and reported them independently
verified (2026-12-17). A read-only read-back on 2026-12-18 of ruleset "Protect main" (id `20273941`,
enforcement `active`, target `~DEFAULT_BRANCH`, no bypass actors, updated 2026-12-18T01:27Z) shows:

- deletion blocked;
- non-fast-forward blocked;
- required status check **`verify`** with `strict_required_status_checks_policy: true`, so branches
  must be up to date;
- a **`pull_request`** rule: 0 required approvals, stale reviews dismissed on push, and merge, squash
  and rebase allowed.

A required pull request and the up-to-date requirement are now enforced by GitHub. Claude made no
ruleset change.

## 2026-12-18 — #216 merged; owner correction round 2 recorded

Appended. The owner merged #216 (exact head `bca21f5e…`, merge `17ff0cc`); the catalog release 4
migration is **not applied**. The owner's protected-Preview check for #218 passed: the runtime log of
`dpl_4Gi7ePu7TrxqDz77YEzpZkAGLaQW` (head `b0d6061`) read `VERCEL_ENV=preview without MM_ENVIRONMENT=qa`,
so system identity reaches a Preview function. Production runtime identity is not proven. Corrections
from #179 comment 7831205781 were made on draft PRs #203, #218 and #221, and #219 was refreshed; each
records its own detail (roadmap Phase 6 block). No migration, deployment, activation, credential change
or customer-data access.

## 2026-12-18 — #219 merged (offline workout outbox prototype)

Appended. The owner merged #219 (exact head `12a41b55…`, merge `463635f`): a synthetic-only prototype,
its tests and docs. No migration, no activation, no data change. The #203 recovery edge found in the
same review (a `created` Start never shown cleared its retry record) is corrected on draft #203.

## 2026-12-18 — #203 merged (atomic workout Start, flag OFF)

Appended. The owner merged #203 (exact head `7351dfaf…`, merge `dca2d79`) after independent review.
The adaptive flag stays `false`, so the atomic Start code is not reached by any member. The p6_1 and
p6_3 SQL files remain pending and unapplied. No migration, activation or data change.


## 2026-12-18 — Owner planning decisions for #218 and #221 (nothing executed)

Appended. #218's protected Preview check passed on exact head `41328cf`. Production runtime identity is still
unverified. The owner approved preparing two things:
- a staged production compatibility probe;
- an exact-URL correction (`:443` and other non-exact forms refused).

Neither is deployed. The owner approved implementation planning, separately, for #221 §6 (split-Routine corrections)
and §7 (calves in the two approved 4-day Home lower sessions). Two separate guarded migration plans were prepared.
- No migration was drafted or applied.
- No schedule changed.
- Nothing was published or certified.

The 4-day Home chest-frequency finding remains recorded. There was no merge, push, deployment, credential change or
customer-data access.

## 2026-12-18 — Planning heads pushed; independent review corrections prepared (nothing executed)

Appended. With the owner's authorization these were pushed as fast-forwards to draft PRs, with exact-head `verify` green:
- #218 `7537bcb`;
- #221 `3fb61b7`;
- #215 `a44cd58`.

The corrected-head protected Preview check of #218 passed on `dpl_Bu4CBEN8JoMs2NzW6d5TFtJum1VN` (#218 comment
7852683883).

The independent review held the staged production probe. It replaced the probe with a report-only first release,
prepared for review. It also required the #221 plans to drop every production-wide and member-table query; those
corrections are prepared, with a synthetic harness.

No merge, migration, deployment, publication, activation, credential change or customer-data access. Production
runtime identity remains unverified.

## 2026-12-20 — #218 evidence design revised; #221 test material approved (nothing executed)

Appended.
- **#218.** The owner kept the staged probe rejected and withdrew the report-only mode. #218 keeps its reviewed
  fail-closed guard unchanged (sha256 `8a90454c…`). Production configuration evidence is proposed as a separate,
  diagnostic-only release based on `main`, needing its own review and production authorization.
- **#221.** The corrected migration plans and the synthetic generator and harness are retained. The generator is
  approved as test material only.

No production read, SQL drafting, migration, deployment, publication, activation, credential change or
customer-data access.

