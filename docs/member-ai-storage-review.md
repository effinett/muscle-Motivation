# Member AI storage · Draft review

This proposal complements the guard in #229. Its only caller is an undeployed handler. Do not apply it to a live database. The repository schema snapshot is the design input. Current database state has not been checked.

## Before connecting a provider

- Verify the target tables, privileges, default grants and constraints independently. Test on a disposable PostgreSQL instance with synthetic accounts A and B. A migration and any recovery each require separate approval.
- Only the server may select the feature, model and limits. Use the authenticated account for every read and write. Always scope history by user and conversation together. Never put meal images, tokens or profile dumps in chat history. Obtain a retention, user deletion and consent decision before storing any conversation.
- Keep model access off until token and image bounds, per-call worst-case prices and monthly limits are approved. Use a single currency and integer millionths. Both new features share the monthly limits. Typed Quick Log counts toward the total ceiling from its existing `ai_usage` rows at a fixed worst-case price, and is never blocked or changed. No provider retries against one reservation. An unknown outcome retains its full cost. `settle_member_ai` lowers a reservation to its actual cost once, and never raises it.
- The monthly row serializes new reservations. Verify concurrent requests at the final budget slot yield at most one successful reservation. Test duplicate request IDs, a UTC day rollover, month rollover, account deletion, denied access and an injected usage insert failure. Confirm rollback leaves no partial balance. Verify rejecting a photo reservation as a Coach history key and rejecting another member's reservation.
- Test browser roles have no direct reads or writes and cannot execute the reservation function. Confirm the existing own-usage read policy exposes no private content. Recovery starts with disabling callers. Preserve accounting and history until an approved recovery plan is tested.

## Checked locally on 2026-12-29

`bash benchmarks/test-member-ai-storage.sh` runs the draft on a throwaway PostgreSQL 16 with made-up accounts.
All 89 checks pass: racing requests for the last budget slot, 100 pilot requests at once against $25, the ten-place
invitation limit, Quick Log accounting, duplicate IDs, day and month rollover, settlement,
account isolation, browser roles, rollback, deletion and recovery. Deliberately broken copies fail it.

This does not check the live database, its default grants or real billing.

## Offline reservation adapter

`api/_member-ai-reservation.js` exposes a factory for the guard's server-side `reserveOnce` dependency. Supply only a trusted RPC client after the route environment check. The adapter forwards the nine named parameters in the pending SQL signature. Only an explicit `reserved` response with a null error allows inference. A transport error can follow a committed transaction, so callers must preserve the original request ID and avoid automatic retries.

Tests use a simulated client. No client is configured or connected here. The SQL checks and simulated calls cannot verify deployment privileges, actual transaction isolation or real provider billing.
