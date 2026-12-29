# Coach v1 and photo logging · Foundation record

**Status: built, simulated only, switched off.** Nothing here is deployed, connected to a provider or
visible to members. No live model has answered a question or read a photo. The roadmap (§4.4, §5.4.8,
§12.7) stays in charge of scope and gates.

## How a request runs

`api/_member-ai-route.js` (not a deployed route) → allowed environment → field and size checks → signed-in
member → active membership read on the server → feature input checks → spending reservation → one model
call, no retry → checks on the reply → settle the actual cost.

| File | Job |
|---|---|
| `api/_member-ai.js` | Order of the checks above. Unknown outcomes keep the full reserved cost |
| `api/_member-ai-policy.js` | Limits, prices and switches. **All off and empty** |
| `api/_member-ai-provider.js` | The single model call. No tools, no retries |
| `api/_member-ai-reservation.js` | Reserve and settle through the pending database functions |
| `api/_coach-data.js` | Read-only (GET) reads of the member's own rows, with the member's own token |
| `api/_coach-context.js` | Turns rows into numbered facts, using the app's own calculations |
| `api/_coach-guard.js` | Referral topics before the call, answer checks after it |
| `api/_coach.js`, `api/_photo-parse.js` | Coach and photo input, instructions and reply shape |
| `food-photo.js` | Browser photo preparation and the hand-off to the shared food engine |

## What keeps Coach trustworthy

- **Read-only.** The model gets no tools. The Coach files contain no write. Answers claiming a change are refused.
- **Grounded.** Every number with a unit must match a record the answer cites. The member sees those records.
- **Honest about gaps.** Unreadable or possibly incomplete data is called unavailable, never zero.
- **Food entries** are described as the member's own log, never as verified provider values (roadmap §10.5).
- **Health topics** get fixed reviewed text. A pattern list catches some without a call. The model must also
  classify every question, and its own words are never shown for a referral.
- **Under 18:** Coach refers out. Onboarding currently accepts ages 14–99.
- **Failure:** a short rules-based answer from the same facts, labelled as such.

## What keeps photo logging trustworthy

- The photo is resized and re-encoded on the phone. The server strips remaining metadata and never stores it.
- The model returns food names and portions only. Nutrition comes from the shared USDA engine.
- A brand is never accepted from a photo. Food with no known size says so instead of quietly showing 100 g.
- Every item is marked estimated. Nothing saves until each item is matched or removed and the member confirms.

## Known limits

- Patterns caught 11 of 21 serious questions written after tuning, and 2 of 21 before six were widened.
  The rest depend on the model's classification, **which has not been tested live**.
- Checks compare numbers and stock phrases. Two wrong answers made only of words still pass, and are
  recorded in `coach-evaluation/baseline.json`.
- Question patterns are English only.
- The cost ceiling assumes 1,500 tokens of provider overhead for structured replies. Measure it.
- Conversations are not saved, and each question stands alone.

## Proposed launch scope (needs the owner's ruling, §12.7)

| Item | Proposal | State |
|---|---|---|
| 4.4.1 conversation | Reduced: single questions, no saved history | Built, off |
| 4.4.2 cost | Launch-required | Built, limits empty |
| 4.4.3–4.4.6 profile, training, nutrition, progress | Launch-required, read-only | Built, off |
| 4.4.7 in-workout | With the Active Workout redesign | `api/_coach-workout.js` ready, not connected |
| 4.4.8, 4.4.9 launcher and sheet | After the pilot and design approval | Not built |
| 4.4.10 Insight upgrade | After launch, unless the owner says otherwise | Not built |
| 4.4.11 evaluation | Launch-required | Simulated part built, live part not run |

## Before either feature can be switched on

**Owner decisions**
1. Launch scope above, and the pilot plan.
2. Model, prices with a checked date, monthly ceiling, per-member ceiling, daily limits.
3. Whether text Quick Log joins the shared monthly ceiling. Today it has only its own daily limit.
4. Minimum age, and whether 1,200 kcal is the right point to refer out (the app has no floor of its own).
5. Privacy: there is **no privacy page in this repository**. Members need to be told what is sent, to whom,
   and for how long the provider keeps it. Some models require 30-day retention.
6. Qualified review of the referral wording.

**Separate authorizations**
1. Read-only check of the live tables, then the pending migration (`member-ai-storage-review.md`).
2. A deployed route. `main` has 11 functions and #238 adds one. The Hobby plan is understood to allow 12
   (not confirmed), so this needs a combined route or a plan change.
3. A small paid evaluation with synthetic data: referral classification, answer quality, real meal photos,
   token use and speed.

**On real devices:** iPhone and Android camera and library, HEIC photos, slow or lost connection, screen
readers, and keyboard and safe-area layout.
