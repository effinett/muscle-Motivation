# Muscle Motivation — Documentation Index

One place to find every reference, roadmap and design record in this repository.
Files are **indexed here, not moved** — `AGENTS.md`, source comments and the roadmap
itself link to these paths, so they stay where they are.

## Start with the task

Use [AGENTS.md](../AGENTS.md) for shared operating rules, approvals and delivery. Codex
reads it directly and [CLAUDE.md](../CLAUDE.md) imports it. Open the relevant sections of
[the domain reference](agent-reference.md) for operations (§9), module invariants (§10),
brand, product and feature status (§§13–15), Coach, nutrition and training (§§16–18),
or pages and schema (§§19–20). Section numbers match the operating rules.

For roadmap work, [ROADMAP.md](ROADMAP.md) alone governs phase numbers, execution order,
scope and protected commitments. Use §4 for current gates and §13 for sequencing.

## Roadmap & governance

| File | What it is | Status |
|---|---|---|
| [ROADMAP.md](ROADMAP.md) | Canonical product roadmap (adopted 2026-08-14) | **Authoritative** |
| [ROADMAP-HISTORY.md](ROADMAP-HISTORY.md) | Phase closures, checkpoint records, sequencing rationale | Append-only |
| [ai-master-blueprint.md](ai-master-blueprint.md) | AI vision and engineering principles | Rationale only — numbering superseded |
| [exercise-intelligence-roadmap.md](exercise-intelligence-roadmap.md) | Original exercise-intelligence plan | Rationale only — numbering superseded |
| [pwa-foundation.md](pwa-foundation.md) | PWA install + service-worker design record | Design reference — numbering superseded |

## Architecture & design references

| File | Domain | Code it describes |
|---|---|---|
| [architecture.md](architecture.md) | Per-module reference for every shared core (contracts, invariants, seams, tests) | All shared `*-core.js` / `food-*.js` / `exercise-*.js` modules |
| [food-resolution-core-design.md](food-resolution-core-design.md) | Shared food resolution (Phase 4.2.1) | `food-core.js` and siblings |
| [exercise-intelligence-architecture.md](exercise-intelligence-architecture.md) | Exercise taxonomy + resolution design | `exercise-core.js` |
| [exercise-intelligence-foundation.md](exercise-intelligence-foundation.md) | Shipped exercise-core reference (Phase 4.2.1E/F) | `exercise-core.js`, workout picker |
| [coach-v1-foundation.md](coach-v1-foundation.md) | Coach v1 and photo logging: design, limits, what is left before launch | `api/_coach*.js`, `api/_member-ai*.js`, `api/_photo-parse.js`, `food-photo.js` |
| [ai-cost-model.md](ai-cost-model.md) | AI cost estimates, the $25 pilot ceiling and the proposed $5 test | `coach-evaluation/cost.js`, `live-plan.js` |
| [privacy-data-flow.md](privacy-data-flow.md) | What data goes where, and draft AI disclosures (not approved) | All pages and `api/` |
| [member-ai-storage-review.md](member-ai-storage-review.md) | AI spending storage draft | `supabase/pending/member_ai_budget_and_history.sql` |
| [progression-spec.md](progression-spec.md) | Progressive-overload rules | `progression.js` |

## Historical SQL (reference only — never re-run)

| File | What it is |
|---|---|
| [phase1-metadata-backfill.DRAFT.sql](phase1-metadata-backfill.DRAFT.sql) | Early exercise metadata backfill draft (57-row catalog) |
| [phase-4-2-1k-pr-identity.sql](phase-4-2-1k-pr-identity.sql) | Phase 4.2.1K PR / custom-exercise identity migration record |

Tracked migrations live in `../supabase/migrations/`; the authoritative schema rebuild file is
`../supabase/schema/current-schema.sql` (see `../supabase/README.md`).

## Other references elsewhere in the repo

| Location | What it is |
|---|---|
| `../nutrition-evaluation/README.md` | Nutrition evaluation suite + baseline governance (authoritative) |
| `../nutrition-evaluation/BASELINE.md` | Current approved baseline summary |
| `../nutrition-evaluation/HISTORY.md` | Approved-milestone timeline (append-only) |
| `../coach-evaluation/README.md` | Coach and photo evaluation + baseline governance (simulated only) |
| `../supabase/README.md` | Database structure record (no data, no secrets) |
| `../benchmarks/` | Food + exercise resolution benchmark corpora |
| `../.github/workflows/ci.yml` | CI — **Continuous Evaluation** / required check `verify` |

## Rules for adding docs

- New design records go in `docs/` and get a row in this index.
- Never reuse or renumber a roadmap phase here — `ROADMAP.md` owns numbering.
- A superseded doc stays in place, marked superseded, for its rationale.
