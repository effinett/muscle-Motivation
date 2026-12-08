# muscle-motivation-test-fixtures (PRIVATE)

Private store for **approved, customer-free test fixtures** used to validate Muscle Motivation
database changes in disposable environments. Owner-approved 2026-12-07 (Effi). Readable by the two
development agents (Claude, Codex) and the owner only.

## What may live here
- Test fixtures the owner has explicitly approved, each with a complete manifest (below).
- Manifests, checksums, and documentation describing provenance and how a fixture is verified.
- Validation workflows that run only in disposable GitHub-hosted runners.

## What must never live here
- Customer or user data of any kind (no rows from user tables, no emails, ids of real people, logs).
- Credentials of any kind: database URLs or passwords, API keys, JWTs, service-role keys, tokens.
- General database dumps or backups. Every fixture is limited to the approved table(s).
- Repository secrets. Workflows here use no secrets; they read only this repository and the public
  application repository at a pinned commit.

## Fixture rules
1. Each fixture lives in its own folder with a `manifest.json` and a `README.md`.
2. The manifest records: approval (who, when, exact scope), source identity (non-secret), method
   (e.g. connector-generated, *not* a byte-identical `pg_dump`), snapshot/consistency method, server
   version and session settings (UTC, `C` collation), complete column inventory, row count, exact digest
   SQL and full digests, every artifact's SHA-256, a customer-data and dependency review, and the reviewer.
3. Changes arrive by pull request only. A fixture is not used until its manifest is independently reviewed.
4. A fixture that changes its source reference is a **new** fixture with a new approval, not an edit.

## Fixtures
| Folder | Contents | Status |
| --- | --- | --- |
| `phase5-exercises/` | `public.exercises` schema + 177 shared catalog rows from MM1 (catalog release 2), connector-generated 2026-12-08 | **awaiting independent review** — not to be used until reviewed |

## Validation workflow
Proposed in a separate pull request and **not run until independently reviewed**. `.github/workflows/validate-db.yml`
runs **only by manual dispatch** on a standard GitHub-hosted runner. It validates its inputs as data, checks out
the public application repository at full commit SHAs, verifies the eight Phase 5 payload files against
`validation/phase5-payload.sha256`, builds PostgreSQL 17.6 from checksum-verified source, then **blocks all IP
networking for the unprivileged test user (loopback included)** before restoring any fixture or running tests.
Evidence is uploaded only after a fail-closed sanitization gate. No secrets, no exposed ports, no production
connection. Standard runners in a private repository draw on the account's included minutes; with no budget
above $0, usage stops instead of being billed.
