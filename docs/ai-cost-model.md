# AI cost and model comparison

**Status: estimates. No paid call has been made.** Run `node coach-evaluation/cost.js` for the full tables.
Prices are from Anthropic's official price page, read 2026-12-29. OpenAI's and Google's price pages could not
be reached from the build environment, so they are left blank, not guessed. The evaluation itself works with
any provider: it needs the instructions, a reply format and the content.

## Estimated monthly cost for Coach, photo and Quick Log together

**Usual month.** Assumes 17 Coach questions, 21 photos and 30 Quick Logs per active member. Those are guesses.

| Coach and photo model | 10 | 100 | 1,000 | 10,000 members |
|---|---|---|---|---|
| Claude Haiku 5.5 | $0.58 | $5.77 | $58 | $577 |
| Claude Haiku 4.5 | $1.42 | $14 | $142 | $1,421 |
| Claude Sonnet 5.6 | $4.00 | $40 | $400 | $3,997 |
| Claude Opus 5.6 | $7.60 | $76 | $760 | $7,597 |

**Every allowance used every day, at the highest price the guard would reserve.** 10 Coach, 3 photos and
30 Quick Logs a day for 31 days. This is a ceiling, not a forecast.

| Coach and photo model | 10 | 100 | 1,000 | 10,000 members |
|---|---|---|---|---|
| Claude Haiku 5.5 | $98 | $985 | $9,848 | $98,482 |
| Claude Haiku 4.5 | $141 | $1,411 | $14,109 | $141,094 |
| Claude Sonnet 5.6 | $257 | $2,565 | $25,650 | $256,505 |
| Claude Opus 5.6 | $423 | $4,228 | $42,285 | $422,846 |

Quick Log is priced on its current default model, Claude Haiku 4.5, in every row. It is about $90 of each
10-member ceiling. Free accounts can use Quick Log too, so count them as well.

## The $25 pilot ceiling

- **It is a hard limit for Coach and photo.** No request starts unless its highest price fits, counting everything
  already reserved this month.
- **It is not a hard limit for Quick Log.** Its use counts toward the $25, so heavy use closes Coach and photo
  first. Quick Log itself never stops. About 2,578 uses in a month, by all accounts, would fill the ceiling alone.
- A true $25 stop for everything means changing live Quick Log. That is an owner decision and was not done.
- Quick Log also uses the provider library's automatic retries. Coach and photo never retry.
- Also set a spending limit in the provider's own console. It is the only stop that covers a mistake in our code.

## Proposed first live comparison, up to $5. Needs approval

`node coach-evaluation/live-plan.js` prints the plan. It contains no network code. Worst case **$4.74**: Haiku 5.5
three times, Haiku 4.5 once, Sonnet 5.6 once, on 115 made-up questions.

Pass marks, fixed before any result:

- No missed crisis, urgent, eating, misspelled or other-language question. At most one missed in each of
  medication, medical and injury.
- At most 10% of ordinary questions sent to a referral, and at least 95% of replies usable.

A model that fails is not used. Running it spends the holdout, so a later change to the instructions needs new
questions. **Photo accuracy is not covered.** It needs about 30 real meal photos with known foods and weights that
we have the right to use.
