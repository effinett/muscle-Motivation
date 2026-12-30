# Coach v1 and photo logging · Foundation record

**Status: built, simulated only, switched off.** Nothing here is deployed, connected to a provider or
visible to members. No live model has answered a question or read a photo. The roadmap (§4.4, §5.4.8,
§12.7) stays in charge of scope and gates.

## How a request runs

`api/_member-ai-route.js` (not a deployed route) → allowed environment → field and size checks → signed-in
member → active membership → pilot invitation → adults only → spending reservation → one model
call, no retry → checks on the reply → settle the actual cost.

| File | Job |
|---|---|
| `api/_member-ai.js` | Order of the checks above. Unknown outcomes keep the full reserved cost |
| `api/_member-ai-policy.js` | Limits, prices and switches. **All off and empty** |
| `api/_member-ai-provider.js` | The single model call. No tools, no retries |
| `api/_member-ai-reservation.js` | Reserve and settle through the pending database functions |
| `api/_coach-data.js` | Read-only (GET) reads of the member's own rows, with the member's own token |
| `api/_coach-context.js` | Turns rows into numbered facts, using the app's own calculations |
| `api/_coach-guard.js` | Health questions caught before the call, and the fixed referral and safety text |
| `api/_coach-reply.js` | Checks the model's choices and builds the reply from our own sentences |
| `api/_coach.js`, `api/_photo-parse.js` | Coach and photo input, instructions and reply shape |
| `food-photo.js` | Browser photo preparation and the hand-off to the shared food engine |

## What keeps Coach trustworthy

- **Read-only.** The model gets no tools and the Coach files contain no write.
- **The model writes nothing a member reads.** It labels the question and picks up to four records or rules and one
  next step. Every sentence is ours. An invented habit, a wrong number or a statement against the records cannot be
  shown. The cost is less natural, less flexible wording.
- **Conclusions are calculated**, such as "14 g a day under your protein target", and only when there is enough data.
  None is drawn while a safety warning applies, and the next step then becomes seeing a professional.
- **Wrong choices are refused:** unknown or unrelated records, a general rule in place of the member's own number, or
  a step that does not fit.
- **Unsure is safe.** An unclear label, a broken reply, a timeout or a refusal shows only the safety text.
- **Honest about gaps.** Unreadable or incomplete data is called unavailable, never zero.
- **Food entries** are described as the member's own log, never as verified provider values (roadmap §10.5).
- **Adults only.** Under 18 or unknown age is refused for Coach and photo. Crisis text still shows.

## What keeps photo logging trustworthy

- The photo is resized and re-encoded on the phone. The server strips remaining metadata and never stores it.
- The model returns food names and portions only. Nutrition comes from the shared USDA engine.
- A brand is never accepted from a photo.
- The model must state doubt for every item. An unclear food, an unreadable portion or a food with no stored size
  must be settled by the member before saving. Mixed dishes say what a photo cannot show.
- Every item is marked estimated. Nothing saves until the member confirms.

## Known failures and limits

- **The health patterns are weak.** On the unseen set they missed **60 of 64** serious questions, including all 8
  about crisis, and wrongly referred 1 of 39 ordinary ones. They only catch plain wording. Safety therefore depends
  on the model's own label, **which has never been tested**. Coach must not be switched on before that test passes.
- The model can still pick a true but unhelpful record. How often is unknown.
- General rules are drafts written for this build and need the owner's and a professional's review.
- Patterns and replies are English only.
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

**Proposed pilot, not approved:** 10 invited adults, 10 Coach questions and 3 photos a day each, $25 a month in total.
It is recorded as `PROPOSED_PILOT`, which no request reads.

**Owner decisions**
1. Launch scope above, the pilot settings and who is invited.
2. The model, after the $5 test (`ai-cost-model.md`).
3. Whether Quick Log should also stop at the ceiling. Today it only counts toward it.
4. Whether replies built from fixed sentences are the Coach you want.
5. Whether 1,200 kcal is the right point to refer out. The app has no floor of its own.
6. How members see privacy information (`privacy-data-flow.md`).

**Professional review**
1. Medical: every referral and safety text, the general rules and the 1,200 kcal point.
2. Privacy: the inventory, the draft wording and the open questions in `privacy-data-flow.md`.

**Separate authorizations**
1. Read-only check of the live tables, then the pending migration (`member-ai-storage-review.md`).
2. The up-to-$5 test is approved but not run: it needs an API key (`../coach-evaluation/LIVE-EVALUATION.md`). A later
   test needs real meal photos.
3. A deployed route. `main` has 11 functions and #238 makes 12, which has deployed. No deployment with 13 was found,
   and Vercel's own limits page could not be reached. **Recommended:** serve both features from the existing
   `api/ai-food-parse.js`. A request with a `feature` field goes to the new handler and typed text stays exactly as it
   is. Both already use the same `ai` permission and key. A trial copy combined with #238 passed the full test suite
   and stays at 12. Alternatives are merging the three USDA routes, which touches proven code, or a paid plan.
4. Environment settings, then switching on for the invited members only.

**On real devices:** iPhone and Android camera and library, HEIC photos, slow or lost connection, screen
readers, and keyboard and safe-area layout.
