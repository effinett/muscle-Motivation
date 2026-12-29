# Data-flow inventory and draft AI disclosures

**Status: engineering inventory from the code on 2026-12-29. Not legal advice, not approved, not published.**
The drafts in section 5 need the owner and a qualified privacy professional. This repository has **no privacy
page and no terms page**, and no page links to one.

## 1. What leaves the member's device today

| Data | Goes to | Why | Kept |
|---|---|---|---|
| Email, password | Supabase Auth | Account | Until the account is removed |
| First 5 characters of the password's SHA-1 hash | api.pwnedpasswords.com | Leaked-password check. The password never leaves | Not by us |
| Profile (name, age, gender, body data, goal, targets) | Supabase `profiles` | Targets and Programs | Until removed |
| Food, workouts, weight, measurements | Supabase, tied to the account | The app itself | Until removed |
| Typed Quick Log sentence (up to 300 characters) | Vercel function, then Anthropic | Turns text into foods | Not stored by us. Anthropic: section 4 |
| One row per Quick Log: account, route, time | Supabase `ai_usage` | Daily limit | No end date |
| Food search text (up to 80 characters), result count, choice | Supabase `food_search_events` | Search quality. No account id. Emails and long numbers are dropped | No end date |
| Food search text, barcode | USDA. Some also Open Food Facts | Food data | Their terms |
| Setup and visit steps with a random id | Supabase `funnel_events` | Signup analytics. No account id | No end date |
| Name and email from the free guide form | Supabase `leads` | Follow-up | No end date |
| Email, account id, product | Stripe | Payment. Card details go straight to Stripe | Stripe's terms |
| Browser error type, trimmed message, page, short session id | Vercel logs | Fixing crashes | Vercel's log period, not confirmed |
| Quick Log server errors, as reported by the provider's library | Vercel logs | Fixing failures. Not meant to hold the sentence, but a fragment is possible | Same |
| Page requests (IP address, browser) | Vercel, Google Fonts, jsDelivr, unpkg | Loading pages, fonts and scripts | Their terms |
| Unsent workouts | The phone's own storage | Offline workouts | Until synced or cleared |

Cloudflare Turnstile code exists but has no site key, so it is off.

## 2. What Coach and photo logging would add (switched off)

**Coach question**

1. The question, a request id and the date go to our server with the member's sign-in.
2. The server checks the question against health patterns. A match gets fixed text. **Nothing goes to an AI provider.**
3. Otherwise the server reads the member's own rows with the member's own access.
4. The AI provider receives: goal, experience, targets, today's and recent food totals, weight, body fat and
   waist trend, workout counts, workout, Program and exercise names, last sets, data warnings, and the question
   as typed.
5. It never receives: name, email, account id, age, gender, payment data, notes or individual food names.
   A member could type any of these into the question.
6. The reply picks record ids. We show our own sentences.

**Photo**

1. The phone redraws the photo at 1,280 pixels or less. That drops location and camera data.
2. Nothing is sent until the member taps **Analyze photo**.
3. The server reads the member's age, removes any leftover metadata and sends the picture with fixed
   instructions. No account data goes with it.
4. The photo is never written to a database, file or log by our code. A photo can still show faces, mail or a room.
5. Only food names and portions come back. The member confirms before anything is saved.

**Kept by us**

| Record | Contents | Removed |
|---|---|---|
| `ai_usage` | Account, feature, time | With the account |
| `member_ai_reservations` (pending) | Account, request id, feature, model, tokens, cost | With the account |
| `member_ai_month` (pending) | One monthly total. No person | Kept |
| `member_ai_pilot` (pending) | Account, place 1 to 10, date | With the account |
| `member_coach_turns` (pending, **unused**) | Would hold questions and answers | With the account, or by conversation |

Questions, answers and photos are not stored. Logs hold only short reason codes.

## 3. Deletion

- Deleting the Supabase account removes every row tied to it (`ON DELETE CASCADE`).
- **There is no way for a member to delete their account or export their data in the app.**
- Not removed with an account: `leads`, `food_search_events`, `funnel_events` and Stripe records.
- Backups were not checked.

## 4. Outside providers: known and unknown

| Provider | Found on its official pages, 2026-12-29 | Still open |
|---|---|---|
| Anthropic | Prompts and replies are not kept by default, with exceptions: some newer models require 30 days, and flagged content can be kept up to 2 years. Kept data is not used for training without permission. Reply formats can be cached up to 24 hours | This account's actual settings, the signed agreement, and the rules for the model finally chosen |
| Vercel | Site not reachable from the build environment | Log retention on our plan, regions, data agreement |
| Supabase | Site not reachable | Region, backup retention, data agreement |
| Stripe, USDA, Open Food Facts, font and script hosts | Not checked | Terms and agreements |

## 5. DRAFT wording. Not approved. Do not publish

**Before the first Coach question**
> Coach is an AI feature for adults. To answer you, we send your question and a summary of your goal, food
> totals, weight and training to our AI provider, [provider]. We do not send your name, email or age. We do not
> save your questions. [Provider] may keep them for [period]. Coach is not medical advice and can be wrong.
> Please do not type private or medical details.

**Before the first photo**
> We send this photo to our AI provider, [provider], to suggest foods and portions. We remove location data and
> do not save the photo. [Provider] may keep it for [period]. Please keep people and private papers out of the
> picture. Estimates can be wrong, so check each item before you save.

**Quick Log, already live**
> When you use Quick Log, the text you type is sent to our AI provider, Anthropic, to find your foods.

## 6. For a qualified professional

1. Whether body, food and weight data is health or sensitive data where members live, and which consent it needs.
2. Whether Quick Log needs its own disclosure now, since it is already live.
3. A privacy policy, terms, provider agreements and a list of outside providers.
4. Age rules. Setup accepts ages 14 to 99. Coach and photo require 18, based on the age the member typed.
5. How long to keep `leads`, `food_search_events`, `funnel_events` and `ai_usage`.
6. Account deletion and data export.
7. Medical review of every referral and safety text in `api/_coach-guard.js` and rule in `api/_coach-context.js`.
