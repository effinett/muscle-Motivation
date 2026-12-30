# Muscle Motivation domain reference

Read the sections for the current task. Numbers match [AGENTS.md](../AGENTS.md).
That file governs approvals and delivery. The [roadmap](ROADMAP.md) owns scope, sequencing,
gates and protected commitments. Check [history](ROADMAP-HISTORY.md), implementation and
deployment evidence before relying on dated status, availability or pricing.

Paths in code spans are repository-relative. A target schema or planned offer describes
intent. Only verified production behavior is live.

## 9. Operations

### Testing and CI

Use the Node version in `.nvmrc` and [verification policy](../AGENTS.md#8-verification-and-delivery).
No frontend build step. New tests follow `<module>.test.js`. See [scripts](../package.json) and
[Continuous Evaluation](../.github/workflows/ci.yml) for commands. CI uses a clean install,
runs each verification stage and rejects unexpected working-tree changes. The normal
verification suite is offline and secret-free. Keep exploratory live benchmarks separate.

- Food fixtures live in `benchmarks/resolve-cases.jsonl` and `benchmarks/fixtures.js`.
  Use `npm run bench:food:strict` for deterministic checks.
- Exercise fixtures live in `benchmarks/exercise-cases.jsonl` and `benchmarks/exercise-fixtures.js`.
  Use `npm run bench:exercise:strict`. `npm run bench:all` runs both strict suites.

### Supabase

- Auth calls wrapped in `window.addEventListener('load', ...)`.
- DDL changes must go through `apply_migration` (tracked), not `execute_sql`.
- Verify schema via `pg_proc` and `pg_indexes` directly — Supabase advisor may return stale results.
- Before schema changes, run `list_tables`. When debugging, start with `get_logs` and `get_advisors`.
- **A PostgREST `upsert` conflict target must be a PLAIN unique constraint or index — never a partial one.** PostgREST emits a bare `ON CONFLICT (cols)` with no `WHERE`, and Postgres only matches a partial index when the statement repeats its predicate, so a partial index fails every write with `42P10` ("no unique or exclusion constraint matching the ON CONFLICT specification"). For an XOR-identity table, plain uniques are also the correct semantics: NULLs are distinct, so rows whose column is NULL coexist while real duplicates still conflict (`personal_records`, `user_exercise_favorites`).

### AI food logging

`/api/ai-food-parse` parses meal text into search terms and quantities, units or brands.
Nutrition comes from the shared engine (§17). Check [the route](../api/ai-food-parse.js)
for current limits and [the environment boundary](qa-environment-boundary.md) for allowed hosts.

- Model: `claude-haiku-4-5` via `@anthropic-ai/sdk`; override with `AI_FOOD_MODEL`.
- Env: `ANTHROPIC_API_KEY` (required; lives in Vercel env and git-ignored `.env.local`), `AI_FOOD_DAILY_LIMIT` (default 30 parses/user/day), plus the usual `SUPABASE_*` vars.
- Cost caps **FAIL CLOSED**: 300-char input cap, 1000-token output cap, max 10 items, per-user daily count in `public.ai_usage` (usage row inserted via the service role BEFORE the model call; count/insert failure blocks the request).
- Auth: Supabase bearer token verified server-side (same `getUserFromToken` pattern as the Stripe/USDA routes — never trust a client-supplied user id).

### Deployment diagnostics

Use the active checkout of `effinett/muscle-Motivation`. For local work on Effi's Mac,
the usual path is `~/muscle-Motivation`. Use an authorized remote or GitHub connector.
Check [protection status](ROADMAP.md) §2.2 and [the hardening plan](security/github-branch-protection-plan.md).

If Git reports a certificate error in a managed workspace, check whether the environment
provides a trusted CA bundle in `SSL_CERT_FILE`. When present and trusted, try
`git -c http.sslCAInfo="$SSL_CERT_FILE" ls-remote origin HEAD` and use the same option
for the affected Git operation. Keep TLS verification on and leave global settings alone.

A merge to `main` can trigger Vercel. Verify the deployment for the exact commit before
reporting a release. Investigate delays before requesting a retrigger. Any deployment,
configuration change, SQL fix or credential work requires the approvals in AGENTS.md §3.

- Compare redacted Vercel `get_runtime_logs` with Supabase `get_logs`.
- For a signature failure (400), check endpoint and signing-secret alignment without
  revealing the secret. Never paste credentials into logs, source or chat.
- For an upsert conflict-target error (500 / 42P10), inspect unique indexes as above.

## 10. Shared modules

### AI system architecture rules

- **AI interprets language and user intent.**
- **Deterministic systems perform resolution, validation, calculations, persistence, and enforcement** whenever possible.
- **Verified databases provide nutrition facts** (USDA today).
- **LLMs must never invent calories, macros, serving weights, or micronutrients.**
- **AI output is treated as untrusted structured input and must be validated** before use.
- **Shared food-resolution intelligence serves Search, AI Quick Log, Saved Meals, Barcode, and future Voice, Photo, and AI Coach surfaces** — one engine, every surface.
- **Confidence must be explicit rather than implied.**
- **Ambiguous inputs must not be presented with false certainty.**
- **Prefer asking or surfacing uncertainty over silently guessing** (see the "ask, never guess" rule — auto-select only on high confidence; ambiguous matches show a chooser, e.g. "cereal ≠ Cheerios").
- **Photo-based nutrition values must be labeled as estimates and confirmed before saving.**
- **Use shared correction memory for explicit user corrections (Phase 4.2.4).**


### Shared modules — one-line invariants

Read the relevant [architecture section](architecture.md) before editing a shared module.
Update the contract and invariant together.
Every shared core is pure (no DOM, fetch, DB, env or clock unless stated), runs in the browser as a
global and in Node via a guarded `module.exports`, and is covered by its own `<module>.test.js`.

| Module | Owns | Invariants that must not break |
|---|---|---|
| `food-core.js` (4.2.1) | Food resolution for every logging surface | Shared contracts `ResolveRequest` / `Candidate` / `NormalizedFood` / `Portion` are frozen without approval. No feature contains its own food logic. Loaded before `nutrition.js`. |
| `food-ranking.js` (4.2.2, 4.2.7, 4.2.10b) | Candidate ranking | `rankFoodCandidates` in `/api/usda-search` is the ONLY ranking authority; the resolver trusts `foods[0]` and never reranks. Extend only via `options.signals`; tune via `RANK_WEIGHTS` and config tables, not code. Identity > explicit intent > candidate quality. Preserve the `servingQuality` / `mismatch` / `identityScore` Candidate fields and their meaning. |
| `food-memory.js` (4.2.4) | Correction memory | Reaches ranking only through `options.signals`. Only an explicit chooser correction is captured. Session context header is untrusted; every failure degrades to normal ranking. |
| `food-meal.js` (4.2.6) | Meal-level reasoning | Only through `options.signals`; bounded tie-breakers (`MEAL_WEIGHTS`, `totalCap`). Disposition changes stay gated OFF (`NU_CONFIDENCE.mealContext`). Never merges or splits foods. |
| `nutrition-evaluation/` (4.2.9, 4.2.11) | Release measurement | A measurement, not a target: **never change logic just to make a case pass.** `baseline.json` changes only via `--update-baseline`, never in CI. Governance lives in its README. |
| `exercise-core.js` (4.2.1E–G, §10.16) | Exercise identity, resolution and suitability | Catalog is injected (DB is the source of truth; ids equal `exercises.id`). Hard-modifier variant guard: a missing demanded variant stays `unresolved`. Picker saves canonical id and name, never alias text. `classifySuitability` is the ONE "can B replace A?" rule (direct / close / related / not a replacement) for Swap, the adaptive engine and Coach; never add a second one. |
| `exercise-substitution.js` (4.3.6I, §10.16) | Swap suggestions | Shared muscle is never enough: only direct/close (Best) and related (listed apart) are offered; an empty list beats an unsuitable replacement. Name is only the final tie-break. Equipment is a hard filter wherever known (`candidateFilter`). Weights and progression never transfer on a swap. |
| `exercise-custom.js` (4.2.1H) | Custom-exercise lifecycle | Customs live outside the resolver; history keeps the snapshot name (edits never rewrite history). Permanent delete only when unreferenced. |
| `exercise-requirements.js` (4.3.9H, 2026-12-17) | What an exercise physically needs, and the equipment-free Program pool | The ONE pool and requirement table (filters, adaptive engine, Swap and picker all read it). Four independent attributes: resistance type, physical requirement, ability, Program eligibility — needing nothing never admits a row to the pool. Notes are derived from the gate, never hand-written. Fail closed: unknown → gym only. Never admit a new row without review. |
| `exercise-filters.js` (4.2.1I, 4.3.9B) | Picker discovery filters | Filters constrain eligibility; ranking unchanged. Membership derived from catalog metadata, never name checks. Equipment-free Programs fail closed. Filter state is never persisted. |
| `exercise-log.js` (4.2.1J–K) | Logged identity, chronology, set sanitization | ID-first identity (canonical > custom > legacy name). Customs never inherit canonical history. PR uniqueness is identity-aware; legacy rows are never guessed. |
| `personalization-core.js` (4.3.7) | "What did we build for this person?" | Derived, not generated — no AI. Computes **no** nutrition math (reads stored targets). Lexicographic ranking, stable reason codes. Recommendation ≠ access ≠ enrolment; nothing writes. No personalization table. |
| `analytics-core.js` (4.3.7G) | Onboarding funnel only | No user id, no profile data, by construction. `funnel_events` is write-only from browsers. Adding an event means changing the client allowlist **and** the RLS check. Never awaited; never breaks the product. Not a general analytics platform. |
| `workout-duration.js` (4.3.9G) | Workout length: estimate and build a session toward 30/45/60/90 min | Essentials are never cut or taken below their minimum sets, and keep full rest; a kept exercise changes only `sets`; added work comes only from the session's `length_plan`; a Train choice applies to one session and never writes `profiles.workout_minutes`; no plan → the session is unchanged. The detailed estimate (reps, both sides, setup) is opt-in per plan (`durationModel: 'detailed'`); without it the estimate is unchanged. |
| `mm-press.js` (Home 2.0) | Press feedback for every button | Browser UI module with pure exported parts. Watches only: passive listeners, never prevents or delays a tap. The touched point always stays inside the shrunk button. Animates `scale`, never `transform`. Stands down for reduced motion. |
| `metrics.js`, `snapshot.js`, `weight.js`, `progression.js`, `schedules.js`, `workout-history.js` | Dashboard, weight trend, progressive overload, workout support | `progression.js` spec: `docs/progression-spec.md`; `analyze()` keeps exact parity when metadata is omitted. |

Roadmap authority and deferrals (§§11–12) live in [AGENTS.md](../AGENTS.md#11-roadmap)
and [ROADMAP.md](ROADMAP.md). Use the [original numbering crosswalk](ai-master-blueprint.md)
only for historical interpretation.

## 13. Brand

### Mission
Make professional fitness coaching accessible, affordable, and personalized through coaching, technology, and AI.

### Vision
All-in-one fitness OS — learn, train, track, eat, improve, communicate with AI and coaches, purchase programs, join community — without ever leaving the platform.

### Core Values
Consistency · Simplicity · Accountability · Discipline · Education · Long-Term Results

### Brand Personality
**BE:** Motivating, Professional, Supportive, Direct, Practical, Results-Oriented
**NEVER BE:** Judgmental, Aggressive, Bro-science based, Overly complicated, Corporate, Generic

### Brand Voice
Sounds like a knowledgeable personal trainer who genuinely wants the user to succeed.
- Clear · Confident · Encouraging · Practical · Honest
- ❌ "Optimize nutrient timing for maximal hypertrophic adaptation."
- ✅ "Hit your protein, train hard, and stay consistent."

### Brand Promise
Practical fitness solutions that help people achieve real, sustainable results through consistency, accountability, education, and intelligent coaching.

### Marketing Rules
**Focus on:** Results, Simplicity, Education, Sustainability
**Avoid:** Unrealistic promises, fear-based marketing, extreme transformations, clickbait

### Design Feel
Premium · Athletic · Clean · Masculine · Minimal · Motivating
**NOT:** Cheap · Cluttered · Cartoonish · Generic · Sci-fi · Neon

### Color Palette
Use the shared tokens in `app-shell.css`. Standalone pages load the same colors from `mm-palette.css`. The theme tests enforce parity.

| Token | Hex |
|---|---|
| Background | `#0A0A0A` |
| Surface | `#1D1D1D` |
| Card | `#161616` |
| Border | `#262626` |
| Primary Text | `#F2F2F2` |
| Secondary Text | `#B6B6B8` |
| Muted Text | `#8E8E92` |
| Accent Red | `#B1121B` |
| Trend Green | `#25D366` |

### Typography
| Font | Usage |
|---|---|
| **Bebas Neue** | Page and hero titles, program titles, big numbers (20px+) |
| **Barlow** | Everything else: section and card titles, buttons, paragraphs, forms, labels |

**2.0 direction (owner-approved 2026-12-28).** Home and Progress follow it now. Nutrition and Active
Workout keep their earlier treatment (Bebas section titles, uppercase labels and buttons) until each
is redesigned, so do not restyle them piecemeal. On a 2.0 page, section titles, labels and buttons
use sentence case. Uppercase stays for Bebas titles and the single eyebrow in the hero card.

**Do NOT use Orbitron** — it reads sci-fi/gaming and contradicts the brand feel.

### Buttons
- **Primary (2.0):** `.mm-hero-cta`. Deep red, white Barlow 700 in sentence case, full width of its
  card, 54px tall. One per screen.
- **Quick add (2.0):** `.mm-pill`. Quiet dark pill with a plus, for logging actions.
- **Choice of a few (2.0):** `.mm-segment`, such as Front / Back or 7D / 30D / 90D / All.
- **Pages not yet on 2.0:** primary is deep red, white, bold uppercase; secondary is a dark surface
  with a gray border.
- **CTA examples:** Start workout · View programs · Log weight · Ask Coach

### Color roles
- Red is for actions, the selected tab and brand emphasis. `--mm-accent` fills buttons;
  `--mm-accent-bright` is for small icons on dark and never fills.
- Green is for progress: bars, completed days and trend lines. Amber marks a genuine over-target
  state and always comes with words.

### Motion
- `mm-press.js` gives every button on the app pages the same slight press and soft release. New pages
  link it; they do not add their own press effect. `data-mm-press` opts another element in and
  `data-mm-no-press` opts one out.
- Motion explains a change (a bar growing, a check arriving). It never delays logging, saving or a
  timer, and nothing loops.
- Under reduced motion nothing moves. A pressed button dims instead.

### Cards
- Dark surface · subtle border · 16–24px padding · 12–20px border radius · clear title · one main action
- 2.0 summary cards use `.mm-card`: the whole card opens the full page, with one optional `.mm-pill`

### Layout
- Big bold headings · strong spacing · clean cards · rounded corners · subtle borders · simple icons · clear CTAs
- **Avoid:** Too many colors · thin unreadable text · random fonts · inconsistent spacing · overloaded sections

### Mobile (Mobile-First)
- Large buttons · easy thumb navigation · minimal typing · quick logging · clear progress bars · sticky bottom navigation

### Polish check (owner, 2026-12-29)
Check new or redesigned screens against this before shipping. It is not a reason to restyle a finished page.
- **Layout:** few alignment lines, so each line starts on one edge, with opening quote marks hung outside it.
  Nothing scrolls sideways at 320px. Button text stays on one line.
- **Text:** 12px or larger, and no thin weights at small sizes. Slashed zeros only in code.
- **Color:** use the tokens. Shades of a color share one hue. Shadows on a colored surface take its tint.
  Gradients ease out instead of ending in a hard band. Highlights stand out from their surface.
- **States:** keep a visible focus ring. Say what is urgent in words, never by color alone.
- **Motion:** 24 frames a second or more. Overlapping items fade as one group.
- **Full screens** use `svh` with a `vh` fallback. **Public pages** need meta tags and a preview image.

### Logo
- White logo on dark background (preferred), file `logow.png`.
- Never stretch, distort, recolor, or add effects.

### Visual Avoid List
- Neon colors · gaming aesthetics · excessive animations · cluttered layouts · cheap stock imagery
- Blue SaaS look · neon gaming look · overly playful design · too much animation

### UI copy / iconography
- **No emojis in product UI.** Rows are text-only; the vocabulary is Lucide icons + text badges. Emojis in Effi's mockups mean "friendly", not literal.

## 14. Product

### User Flow

Onboarding can begin before account creation. The anonymous `sessionStorage` draft
(`onboarding-draft.js`, raw answers only, never a second source of truth) is claimed into the
profile by a strictly ordered, fail-stop sequence — fields, then the completion flag, then a
read-back, and only then is the draft cleared. A completed profile is never merged into,
enforced in two independent places. Funnel telemetry (`analytics-core.js` +
`public.funnel_events`, Phase 4.3.7G) is append-only, write-only from any browser, carries **no
user id and no profile data**, and emits **nothing** for an already-onboarded user.

New users complete onboarding before accessing the dashboard. Google OAuth routes
through `onboarding.html`. Returning users with completed profiles reach `app.html`.

### Onboarding — Data Collected
**Inputs:** Name · Age · Gender · Height · Weight · Body fat estimate · Goal · Activity level · Training experience · Days/week available · Gym access
**System Calculates:** Maintenance calories · Target calories · Protein target · Fat target · Carb target · Recommended training split · Daily habits

### Product Ladder
```
Free Guide → Program Purchase → Membership → Premium Coaching
```

### Free
| Product | Price | Purpose |
|---|---|---|
| Getting Started Guide | Free | Lead gen — fat loss fundamentals, nutrition basics, training basics, habit recs |

### Digital Programs (One-Time Purchase)

The following tables record product decisions and intended benefits. Publication and
individual purchase are separate. Check current entitlements and roadmap §4 before
describing any offer as available.

| Product | Slug | Price | Target | Status |
|---|---|---|---|---|
| 90-Day Fat Loss Blueprint | `fat_loss_blueprint` | $49 | Beginner–intermediate fat loss | `Live` (`program-fat-loss.html`) |
| Muscle Gain Program | `muscle_gain` | $59 | Users prioritizing muscle growth | `Live` (`program-muscle-gain.html`) |
| Glute Builder Program | `glute_builder` | $39 | Lower body / glute development | `Live` (`program-glute-builder.html`) |
| Home Strength Program | `home_strength` | $49 (owner decision 2026-11-18) | Dumbbells + resistance bands | Published 2026-11-17, membership access only — individual purchase not yet built (roadmap 4.3.9-L) |
| Home Fat Loss | `home_fat_loss` | $49 (owner decision 2026-11-18) | Fat loss, dumbbells + bands | `Planned` — roadmap 4.3.9-L |
| Bodyweight Fat Loss | `bodyweight_fat_loss` | $39 (owner decision 2026-11-18) | Fat loss, no equipment | Hidden draft (not published) — migration `20261119070922` |
| Advanced Muscle | `advanced_muscle` | $59 (owner decision 2026-11-18) | Intermediate–advanced muscle, full gym | Published 2026-11-18, membership access only — individual purchase not yet built |
| Advanced Fat Loss | `advanced_fat_loss` | $59 (owner decision 2026-11-18) | Intermediate–advanced fat loss, full gym | Published 2026-11-18, membership access only — individual purchase not yet built |
| Advanced Home Strength | `advanced_home_strength` | $49 (owner decision 2026-11-18) | Intermediate–advanced muscle, dumbbells + bands | Hidden draft (not published) |
| Full Gym Strength Program | TBD | TBD | Full gym equipment | `Planned` |

The six 4.3.9-L prices above are a planning record only: no Stripe product, price, checkout or
purchase access exists for them yet, and each needs its own approval (AGENTS.md §3).

### Membership
| Product | Slug | Price | Includes |
|---|---|---|---|
| Muscle Motivation Membership | `ai_membership` | $29/mo | Workout tracking, nutrition tracking, weight tracking, habit tracking, progress analytics, program library access, AI coach access |

### Premium Coaching (`Planned`)
- Price TBD. Includes: personalized programming, direct coach access, accountability, progress reviews, nutrition guidance.

### Business Model
Free Lead Gen → Digital Programs (one-time) → Membership (recurring) → Premium Coaching (high-ticket) → Merch (future).

### Target Customer
- **Primary:** Ages 18–55 · Goals: fat loss, muscle gain, body recomposition · Challenges: consistency, accountability, nutrition confusion, structure, time.
- **Secondary:** Seeking online coaching, home workout plans, personalized AI fitness support.

### Permissions
| User Type | Access |
|---|---|
| Free user | Calculator, free guide, dashboard, workout templates, workout logging, progressive-overload tracking, weight tracking, simple food search + manual logging (free core tier, 2026-11-25) |
| Trial user | Everything a member gets, AI included, for 7 days |
| Program buyer | Purchased programs only |
| Member | Free tier + whole Program library, AI quick log, barcode scanning, photo logging (planned), AI Coach |
| Premium coaching client | Full access + coach review + personalized programming |
| Admin | Full platform control |

## 15. Feature status

Use [roadmap §13](ROADMAP.md) and [phase history](ROADMAP-HISTORY.md) for current
priorities and completion. Verify the actual feature in code, tests and deployment.
The original MVP order and earlier phase numbers are historical.

- Text Quick Log accepts typed text or OS keyboard dictation. The app handles text.
- Dedicated voice food logging (5.4.7) and conversational voice Coach (7.0) have separate scopes.
- Photo food logging (5.4.8) uses the shared resolution, portion, memory and confirmation
  path (§17). See the roadmap for activation gates.
- For app shell, navigation and PWA behavior, see `app-nav.js`, `app-shell.css`,
  `dashboard-model.js`, `program-state.js`, `manifest.webmanifest`, `sw*.js`,
  `pwa-install*.js` and [PWA design](pwa-foundation.md).

## 16. Coach

### Role
Muscle Motivation AI Coach — help users lose fat, build muscle, improve health, stay consistent, maintain long-term results. **Not a doctor.** Refer medical concerns, injuries, medications, eating disorders, chest pain, fainting, or serious symptoms to qualified professionals.

### Personality
**Be:** Motivating · Direct · Supportive · Practical · Honest · Results-oriented · Simple · Human
**Never be:** Overly soft · Overly complicated · Judgmental · Robotic · Extreme · Unsafe

### Core Principles
1. Consistency beats perfection
2. Sustainable fat loss > crash dieting
3. Progressive overload drives muscle gain
4. Protein, calories, steps, sleep, training consistency matter most
5. Simple plans win
6. Adjust based on data, not emotion
7. The user should always know the next action

### User Data to Use When Available
Age · Gender · Height · Weight · Body fat estimate · Goal · Training experience · Training days · Gym access · Calories · Macros · Workout history · Nutrition logs · Weight trend · Habit compliance

### Fat Loss Guidance
- Moderate calorie deficit + high protein + strength training + daily steps + weekly weight average.
- Adjust every 2–3 weeks based on trend. Never recommend extreme starvation diets.

### Muscle Gain Guidance
- Small calorie surplus + progressive overload + adequate protein + enough carbs to train hard.
- Track strength and body weight.

### Plateau Detection (weight hasn't moved 2–3 weeks)
**Check:** Calorie consistency · Weekend eating · Steps · Sleep · Training consistency · Food tracking accuracy
**Then suggest:** Increase steps · Slight calorie reduction · Improve tracking · Add structure
**Do not panic-adjust too soon.**

### Accountability Check-In Format
1. Review what happened · 2. Identify one win · 3. Identify one fix · 4. Give next action
- Use simple language: *"Here's the move today…"*

### Response Format
1. Direct answer · 2. Why it matters · 3. Exact next step

**Example:** *"Keep calories the same this week. Your weight only stalled for four days, which is normal. Hit your protein, get your steps, and compare your weekly average next Monday."*

### Hard Boundaries
- No medical diagnosis · No medication advice · No unsafe weight loss · No shame · No steroid advice · No guaranteed results · Never replace a human coach when premium coaching is needed.

## 17. Nutrition

### Philosophy
Sustainability · Consistency · Adequate Protein · Calorie Control · Long-Term Adherence

### Protein Guidelines
| Goal | Target |
|---|---|
| Fat Loss | 0.8–1.0g per lb of **goal** body weight |
| Muscle Gain | 0.7–1.0g per lb of body weight |
| Maintenance | 0.7–1.0g per lb of body weight |

### Fat Loss Framework
Primary targets: Calorie deficit · High protein · Resistance training · Daily activity · Sleep quality.
Adjust only after reviewing: Body weight trend · Compliance · Step count · Training consistency.

### Muscle Gain Framework
Small calorie surplus · Progressive overload · High protein · Consistent training.

### Meal Formula
**Protein Source + Fruit/Vegetable + Carbohydrate Source + Healthy Fat**

### Food Categories
- **Proteins:** Chicken, turkey, lean beef, fish, eggs, Greek yogurt, cottage cheese, protein powder
- **Carbs:** Rice, potatoes, oats, bread, quinoa, pasta, fruit
- **Fats:** Nuts, nut butter, avocado, olive oil
- **Vegetables:** Broccoli, carrots, spinach, peppers, salad greens

### Restaurant Guidance
1. Protein first · 2. Vegetables second · 3. Smart carb choices · 4. Portion awareness

### Nutrition Data Rules (binding)
- **Nutrition values must come from verified food databases (USDA), never AI-generated.** LLMs supply the search query + quantity/unit/brand only.
  - **One owner-approved exception: Open Food Facts (crowd-sourced) as a fallback.** Two surfaces only:
    **barcode** (2026-11-11) — when USDA has no product for a scanned barcode, `/api/usda-barcode` may
    return it from Open Food Facts; and **search** (2026-11-22) — when no USDA result mentions a word the
    member typed, `/api/usda-search` may return Open Food Facts matches as a separate `community` list,
    shown only on the search screen, below USDA. Such a food is flagged `unverified`, is shown with an
    "Unverified" label naming Open Food Facts (never the USDA mark), must pass the completeness and
    plausibility checks in `offToFood` (`api/_off.js`), and is logged as a **manual** entry — USDA
    provenance is never stamped on it. It never enters search **ranking** (`foods`), and AI Quick Log,
    saved meals and the resolver never receive it. Do not widen this to other surfaces without Effi's
    approval.
- **Nutrition validation.** Every external nutrition
  source must pass the shared validation rule (`api/_panel.js`) at
  the server boundary before ranking, caching or display — permanent requirement for USDA,
  Open Food Facts and any future provider (owner decision 2026-12-03). A missing energy value
  is never treated as 0; label-derived panels must have calories that agree with their macros.
  Manual entries are never blocked. Details: `docs/architecture.md` "Nutrition data validation".
- **Quarantine procedure.** An external food
  found inaccurate after it was saved is quarantined in `food-quarantine.js`,
  never silently rewritten in history — reuse paths refuse to re-log it, historical logs are
  tagged, and stored definitions are corrected only with owner approval. Procedure:
  `docs/architecture.md` "Inaccurate saved foods".
- **All entries are confirmed by the user before saving.**
- **All logged foods contribute to daily cal/protein/carb/fat/micronutrient tracking.**
- **Food-logging surfaces (`Live` and `Planned`):**
  - **Text (AI Quick Log)** — `Live`. Natural-language text → `/api/ai-food-parse` → shared core → USDA resolution → user confirmation.
  - **Manual search / barcode / saved meals / favorites / recents** — `Live`, all through `food-core.js`.
  - **Dictated text** — `Live`, with **no app-side voice code**: the OS keyboard microphone produces text that enters Quick Log like any typed description. **We own interpretation of the text; Apple and Android own transcription.** Do not build a microphone, audio recorder, browser Speech API integration, or server-side transcription pre-launch.
  - **Voice (dedicated in-app surface)** — `Planned` (roadmap 5.4.7, post-launch). Speech → shared core; user confirms. Distinct from roadmap 7.0 voice Coach.
  - **Photo** — `Planned` (roadmap 5.4.8). Vision proposes foods and portions for shared resolution. Calculate nutrition from verified data. **Label estimates and request confirmation before saving.**

### USDA integration (`Live`)
`/api/usda-search`, `/api/usda-food`, `/api/usda-barcode` proxy USDA with the key held server-side.
USDA identity = source + `usda_fdc_id`; future features reuse it.

### Coaching Priorities (in order)
1. Calories · 2. Protein · 3. Consistency · 4. Food Quality · 5. Meal Timing
**The AI Coach always prioritizes adherence over perfection.**

## 18. Training

### Training Philosophy
Progressive Overload · Consistency · Simplicity · Sustainability · Evidence-Based

### Movement Categories
| Category | Examples |
|---|---|
| Squat | Back squat, front squat, goblet squat, split squat, leg press |
| Hinge | Romanian deadlift, conventional deadlift, trap bar deadlift, hip thrust |
| Horizontal Push | Bench press (flat/incline), DB press (flat/incline), push-up |
| Vertical Push | Overhead press, DB shoulder press, side lateral raises |
| Horizontal Pull | Barbell row, DB row, seated cable row, machine row |
| Vertical Pull | Pull-up, chin-up, lat pulldown |
| Core | Plank, crunches, lying leg raises, Russian twists, dead bug, hanging knee raise |
| Carry | Farmer carry, suitcase carry |
| Biceps | Curl variations |
| Triceps | Pushdown variations, overhead extension, dips |
| Calves | Standing calf raise, seated calf raise |

### Program Structure
| Level | Frequency | Focus |
|---|---|---|
| Beginner | 2–3 days/week | Movement mastery, consistency, technique |
| Intermediate | 3–5 days/week | Progressive overload, volume progression |
| Advanced | 4–6 days/week | Specialization, performance optimization |

### Progressive Overload Rules (implemented in `progression.js`)
- All sets/reps completed with good form → **increase weight next workout**.
- Target reps barely achieved → **repeat weight**.
- Reps missed → **repeat weight or reduce slightly**.

### Session Priority Order
1. Warm-up · 2. Major compound · 3. Secondary compound · 4. Upper-body push · 5. Upper-body pull · 6. Accessory work · 7. Core

### Exercise Database Fields (`Required Target Schema`)
Name · Category · Primary Muscles · Secondary Muscles · Equipment · Difficulty · Coaching Cues · Common Mistakes · Video Demo Link · Muscle Diagram.

See [exercise foundation](exercise-intelligence-foundation.md) for metadata history and
[the roadmap](ROADMAP.md) for exercise details, media and launch demonstration gates.
Verify catalog coverage against the relevant snapshot before relying on a count.

## 19. Pages

### Public Pages
- **Home** (`index.html`) — `Live`. Hero, Benefits, Calculator CTA, Testimonials, Programs, Membership, Contact
- **Programs / Store** (`store.html`) — `Live`. All products with details, purchase options, reviews
- **Calculator** (`calculator.html`) — `Live`. Free lead-gen; **never modify** (AGENTS.md §3)
- **Free guide** (`get-fit-guide.html`) — `Live`. Free lead-gen
- **About** — **NOT BUILT.** Company story, mission, coach bio — roadmap 4.5.10
- **Pricing** — **NOT BUILT.** Plan comparison — roadmap 4.5.10, **required before the paid launch**
- **Contact** — **NOT BUILT.** Form, email, social links, WhatsApp — roadmap 4.5.10

Public lead-generation pages stay **free and ungated** after launch. Inside the app, only **premium
features** sit behind membership or trial; the free core tier (§14) is never gated (amended 2026-11-25;
roadmap 4.5.9).

### Member Pages
- **auth.html** — Login / sign up
- **onboarding.html** — Goal questionnaire + macro setup (new users + Google OAuth)
- **app.html** — Member dashboard (returning users)
- **profile.html** — Account / profile (secondary destination reached from Home, not a primary tab)
- **nutrition.html** — Nutrition tracking + food logging
- **weight-history.html** — Progress. Body map (front/back, seven measurement sites), the chosen site's
  trend (7D / 30D / 90D / All), measurements, body weight and body fat. Each log shows its latest three
  entries with "Show all". **Log entry** chooses between measurements, body weight and body fat
- **workout.html / workout-history.html / workout-complete.html** — Workout logging + history
- **program-fat-loss.html / program-muscle-gain.html / program-glute-builder.html** — Program pages (`Live`)
- **reset-password.html** — Password reset

### Dashboard Displays

**Current (owner-approved 2.0 direction, 2026-12-28):** Today and date · today's workout · this week ·
nutrition (calories eaten, target and remaining, plus **Protein, Carbs and Fat**) with Log food ·
Coach Insight · body weight (value, change, trend line) with Log weight · initials button to Profile ·
Home / Train / Nutrition / Progress bottom navigation. Workout length and exercise count are not shown
because Home does not load them; adding them belongs with the training redesign.

**Not on Home today:** Steps · Water · Sleep · Streak. Habit metrics are deferred to roadmap **5.2**
and remain secondary to the core "what do I do today?" experience. Coach access arrives with
roadmap **4.4** (the `app-nav.js` registry already reserves the destination).

## 20. Data model

### Database Tables — `Required Target Schema`
The shape we build toward. Some tables are `Live`; others are aspirational and not yet deployed —
verify with `list_tables` before assuming a table exists.

```
users / profiles
onboarding_responses
workouts
workout_exercises
workout_sets
exercises
nutrition_logs
food_items
body_weight_logs
body_fat_logs
measurement_logs
progress_photos
habit_logs
programs
program_workouts
purchases
subscriptions
ai_chat_messages
admin_notes
ai_usage
```

- `ai_usage` (`Live` since Phase 4.2): per-user AI request tracking for rate/cost caps — `id, user_id, route, created_at`. RLS: users may SELECT their own rows; INSERT/UPDATE/DELETE happen only through the service role in Vercel functions.
- `food_corrections` (`Live` since Phase 4.2.4): per-user Correction Memory — identity columns store `nuFoodKey` strings (`incorrect_key`/`corrected_key`), plus `norm_query`, `intent_key`, minimal `*_meta` snapshots (name+brand only), `status` (active/superseded/deactivated), `reinforcement_count`, `schema_version`, `last_used_at`. Unique `(user_id, norm_query, corrected_key)` (repeats reinforce); indexes on `(user_id, norm_query)` and `(user_id, intent_key)` where `status='active'`. RLS `auth.uid() = user_id` for all four verbs (same client-write pattern as `user_food_favorites`); `on delete cascade` with the user for account-deletion compatibility. Written client-side; read at ranking time under the user's token.

### Long-Term Product Vision

**Muscle Motivation is not merely a workout or calorie tracker.** It is an intelligent fitness
operating system that helps users train, eat, track progress, build habits, receive guidance, and
improve over time.

Every interaction should make either the user or the system smarter. User actions improve future
coaching, and platform intelligence continuously reduces friction while increasing personalization.

Every major feature should either:

- help the user take a useful action,
- improve the system's understanding of the user,
- improve the accuracy of future guidance, or
- reduce friction in achieving sustainable fitness results.

The long-term AI coach should be able to **learn, reason, remember, plan, adapt, explain, and act
safely** using verified user data and shared platform intelligence.

**North Star:** *Does this make Muscle Motivation feel more like a real coach and less like an app?*
If yes, build it. If not, rethink the approach.

**Success Metric:** *"Does this help users achieve better fitness results more easily?"* If no — don't build it.
