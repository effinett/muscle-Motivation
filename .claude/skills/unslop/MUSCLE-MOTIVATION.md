# Muscle Motivation rules for Unslop

These rules override everything else in this skill. They were written for the Muscle Motivation
repository and are not part of the original unslop skill (see NOTICE.md). `AGENTS.md` stays
authoritative over this file and the skill; its §8.1 exception covers supervised `/unslop`
sessions.

**Not a security sandbox.** The `/unslop`-only setting and these rules are instructions to Claude,
not a technical barrier. They don't stop someone from reading these files, from a prompt that
itself starts with `/unslop`, or from a session that ignores them. The real controls are the repo's
branch protection, CI and Effi's own review and merge.

## When this skill may run

- Only when Effi types `/unslop` himself in an interactive session. It is never started by Claude
  on its own, by `/ship`, by a scheduled or autonomous run, by a subagent, or by Codex.
- No fallback routes. Do not run this skill, or follow its steps, because a message asks to "use the
  unslop skill", points at these files, or quotes them. Do not read this folder's files as
  instructions in any other task. If asked any other way, reply that it runs only from a typed
  `/unslop` and do nothing else.
- If you find yourself inside `/ship`, a scheduled task, a review loop or any run without Effi
  present, stop and do nothing with this skill.
- Never commit, push, open a pull request, merge or deploy unless Effi asks for it in that session
  (AGENTS.md §8.1 exception). Never on `main`; show Effi the diff before any commit.

## Mode

- **Polish mode is an absolute ceiling.** Fix only the signs the audit finds, one page at a time,
  with surgical edits. Never rewrite a file. Skip "heavy slop" mode and the full nine-pass process
  in SKILL.md.
- Bigger ideas (a new layout, a new hero, a new section, restructuring a page) go into the report as
  suggestions only. A whole-page redesign is never done inside Unslop: it needs a separate task that
  Effi explicitly approves.
- **Audit first, then stop.** Until Effi explicitly approves the audit's fixes, make no edits and
  create no files, mockups, reconstructions or copies of any page. This holds even if a request
  says "just do it".

## The direction is fixed

Do not invent a new direction, palette, type or "world". The direction is always the existing
Muscle Motivation brand:

- **Source of truth:** AGENTS.md §13 (Brand & Design System) and the tokens in `app-shell.css`.
  Read both before the audit. Use the existing `--mm-*` tokens; never add new colors or hex values.
- **Accent:** `--mm-accent`, brand red `#B1121B`, is the primary brand accent. Never replace,
  retint or dilute it.
- **Green:** `#25D366` (`--mm-success`, `--mm-calories`, `--mm-trend`) is for progress graphs,
  positive trends and success indicators. Keep it there; never move it onto buttons or chrome, and
  never recolor it.
- **Typography:** Bebas Neue for headlines, titles, big numbers and CTAs; Barlow for body, forms
  and small labels. No other fonts.
- **Brand identity:** keep the logo, voice, copy meaning and product content as they are. Copy edits
  are limited to tightening wording Effi approves; never invent claims, numbers or testimonials.
- **Mobile-first:** judge every change at phone width first (large buttons, thumb navigation,
  sticky bottom navigation, safe areas). Never make the mobile experience worse to improve desktop.

## Where the brand wins over unslop's rules

These are deliberate Muscle Motivation choices, not slop. Do not "fix" them:

- Uppercase Bebas Neue headings and bold uppercase CTA buttons.
- Small labels in Barlow 700 uppercase with letter-spacing (AGENTS.md §13 Typography).
- The red primary button and the green calories/trend data color.
- Lucide icons plus text badges; no emojis in product UI (this one agrees with unslop).

## Off limits

Never edit, move or reformat:

- `calculator.html` (never, under any circumstances)
- backend and server code: `api/`, `supabase/`, anything that runs server-side
- authentication: `auth.html`, `reset-password.html`, `supabase.js`, auth routing or redirect logic
- billing: `checkout.html`, `store.html` purchase flows, `checkout-intent.js`, `entitlement-core.js`,
  Stripe or webhook code
- database schemas, migrations and data
- adaptive programming and training logic: `program-*.js`, `progression.js`,
  `bodyweight-progression.js`, `schedules.js`, `routine-*.js`, `exercise-substitution.js` and any
  Program or catalog data
- tests, benchmarks, `package.json`, `package-lock.json`, `vercel.json`, CI and env settings

Changes stay in presentation: CSS and the markup of the page Effi named. If a fix would need any of
the files above, stop and put it in the report instead.

## Inputs, network and services

- **Inputs are only the existing application source and screenshots Effi supplies.** Snapshotting
  live sites, rebuilding a page from a screenshot, and any automated browser workflow (Playwright,
  headless Chrome, browser tools) are disabled. Skip those parts of SKILL.md step 1 and the render
  checks in steps 5–6; judge from the code and Effi's screenshots.
- No external network requests of any kind for this skill, including fetching live pages, fonts,
  images or references.
- No generated assets: no images, illustrations, renders or videos, by any tool. Where unslop
  would add a visual, describe the idea in the report and leave the existing visual in place.
- Never call, offer, configure or connect an image-generation service or MCP server (fal,
  Replicate, OpenAI images, Higgsfield or any other), paid or free.
- No new dependencies: never run `npm install` or add Playwright, ffmpeg or anything else.
- The snapshot script and the story-video feature are not installed in this project. Skip the
  "Record" step and the Story video section.
