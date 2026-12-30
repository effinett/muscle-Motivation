// dashboard-visual.test.js — Phase 4.3.4 V4 structural contract for Home.
//
// Updated for the owner-approved Home direction (2026-12-28): a page title, one
// dominant workout card, the open week strip, then summary cards. These tests
// pin the STRUCTURE and the honesty rules, not pixel values.

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const HOME = read('app.html');
const HOME_CSS = (HOME.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
const HOME_BODY = HOME.slice(HOME.indexOf('<main'), HOME.indexOf('</main>'));
const SHELL = read('app-shell.css');

/* ── 1 · Surfaces ──────────────────────────────────────────── */

test('home: one hero, one insight and two summary cards', () => {
  const count = (re) => (HOME_BODY.match(re) || []).length;
  assert.strictEqual(count(/class="mm-hero"/g), 1, 'one hero');
  assert.strictEqual(count(/class="mm-insight"/g), 1, 'one Coach Insight');
  assert.strictEqual(count(/class="mm-card"/g), 2, 'Nutrition and Body weight');
  assert.ok(!/class="row"|class="card"/.test(HOME_BODY), 'no page-local card class');
});

test('home: the open rows carry no container chrome', () => {
  const row = (HOME_CSS.match(/\.home-row\s*\{([^}]*)\}/) || [])[1] || '';
  assert.ok(row.length, '.home-row exists');
  assert.ok(!/background:/.test(row), 'open rows have no background fill');
  assert.ok(!/border:\s*1px/.test(row), 'open rows have no border');
});

test('home: This week stays open; Nutrition and Body weight use the shared card', () => {
  assert.match(HOME_BODY, /<div class="mm-section">\s*<h2 class="mm-section-label">This week</);
  for (const label of ['Nutrition', 'Body weight']) {
    assert.match(HOME_BODY, new RegExp('<h2 class="mm-card-title"[^>]*><a class="mm-card-link" href="[^"]+">' + label + '</a></h2>'));
  }
});

/* ── 2 · Hierarchy order ────────────────────────────────────────────────── */

test('home: sections appear in the approved priority order', () => {
  const heroAt = HOME_BODY.indexOf('class="mm-hero"');
  assert.ok(heroAt > -1, 'the hero is present');
  let cursor = heroAt;
  for (const label of ['This week', 'Nutrition', 'Coach Insight', 'Body weight']) {
    const at = HOME_BODY.indexOf('>' + label + '<');
    assert.ok(at > cursor, `${label} follows the previous section`);
    cursor = at;
  }
});

test('home: the weight snapshot is named Body weight; Progress stays the destination', () => {
  // Home shows a weight status; the bottom-nav tab owns the full history. They
  // no longer share a name, so "Progress" means one thing.
  assert.match(HOME_BODY, />Body weight<\/a><\/h2>/);
  assert.ok(!/<h2[^>]*>(<a[^>]*>)?Progress</.test(HOME_BODY),
    'no Progress heading remains on Home');

  // The tab, its label and its route are untouched.
  const nav = read('app-nav.js');
  assert.match(nav, /id: 'progress',\s*label: 'Progress',\s*href: 'weight-history\.html'/);
  assert.match(nav, /routes: \['weight-history\.html'\]/);
  // And the destination page itself was not renamed or restructured.
  assert.match(read('weight-history.html'), /wlChartSVG\(/,
    'the Progress page still renders its own full chart');
});

test('home: the redundant "View progress ›" text link stays gone', () => {
  // It was a duplicate of the always-visible Progress tab. The route now lives
  // on the card itself, which is a different affordance: it opens the
  // chart specifically, not the destination generally.
  // Rendered markup only — comments are prose, not UI.
  const visible = HOME_BODY.replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!/View progress/.test(visible), 'no View progress action on Home');
  assert.ok(!/class="home-action"[^>]*weight-history/.test(visible),
    'and no text navigation action was reinstated');
  // The nav still carries the destination.
  assert.match(read('app-nav.js'), /href: 'weight-history\.html'/);
});

test('weight: three distinct interactions, each with its own job', () => {
  // Log a value / inspect the chart / open the destination.
  const card = HOME_BODY.slice(HOME_BODY.indexOf('aria-labelledby="weightTitle"'));
  assert.match(card, /<button class="mm-pill" id="logWeightBtn" onclick="wlOpenModal\(\)">Log weight<\/button>/, 'record a weight');
  assert.match(card, /<a class="mm-card-link" href="weight-history\.html#chartWrap">/, 'inspect the trend');
  assert.match(read('app-nav.js'), /id: 'progress',\s*label: 'Progress',\s*href: 'weight-history\.html'/,
    'open Progress generally');
  assert.ok(!/mm-card-link[^>]*wlOpenModal/.test(card), 'the card navigates; it never opens the modal');
});

test('home: the title and date lead, then the workout card with no second heading', () => {
  assert.ok(!/<h2 class="mm-section-label">Train<\/h2>/.test(HOME_BODY), 'no Train section label');
  const structure = HOME_BODY.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
  assert.match(structure,
    /<h1 class="home-title">Today<\/h1> <time class="home-date" id="homeDate"><\/time> <\/div> <section class="mm-hero"/);
});

test('home: heading structure is a clean outline', () => {
  const h1 = HOME.match(/<h1\b/g) || [];
  assert.strictEqual(h1.length, 1, 'exactly one h1');
  const h2 = HOME_BODY.match(/<h2 class="mm-(section-label|card-title)"/g) || [];
  assert.strictEqual(h2.length, 3, 'This week / Nutrition / Body weight');
  // With the Train label removed, the hero title IS that section's heading —
  // leaving it an h3 would skip a level straight from the h1.
  assert.match(HOME_BODY, /<h2 class="mm-hero-title"/, 'hero title is an h2');
  assert.ok(!/<h3|<h4|<h5|<h6/.test(HOME_BODY), 'no skipped-level headings');
});

/* ── 3 · Hero ───────────────────────────────────────────────────────────── */

test('hero: uses the shared primitive and keeps the dominant action', () => {
  assert.match(HOME_BODY, /<section class="mm-hero" aria-labelledby="todayTitle">/);
  assert.match(HOME_BODY, /class="mm-hero-cta" id="todayCta"/, 'CTA is the hero primitive');
  // The secondary path stays quiet — a text action, never a second slab.
  assert.match(HOME_BODY, /class="home-action home-action--hero" id="todayAlt"/);
  const alt = (HOME_CSS.match(/\.home-action\s*\{([^}]*)\}/) || [])[1] || '';
  assert.ok(!/background:\s*var\(--mm-accent\)/.test(alt), 'secondary action is not a filled button');
  assert.match(alt, /min-height:\s*44px/, 'but it is still a real tap target');
});

test('hero: the alternate path sits INSIDE the card, beneath the CTA', () => {
  // Standing on the background between two sections it read as a competing
  // action; inside the card it is plainly one level below START WORKOUT.
  const hero = (HOME_BODY.match(/<section class="mm-hero"[\s\S]*?<\/section>/) || [''])[0];
  assert.ok(hero.includes('id="todayAlt"'), 'the alternate action is in the hero');
  const ctaAt = hero.indexOf('id="todayCta"');
  assert.ok(ctaAt > -1 && hero.indexOf('id="todayAlt"') > ctaAt, 'and it follows the CTA');

  // Subordinate by type, not by a second button: no accent fill, smaller text.
  const modifier = (HOME_CSS.match(/\.home-action--hero\s*\{([^}]*)\}/) || [])[1] || '';
  assert.ok(modifier.length, '.home-action--hero exists');
  assert.ok(!/background|border:/.test(modifier), 'never a second button');
  assert.match(modifier, /display:\s*flex/, 'it drops onto its own line under the CTA');
  assert.match(modifier, /width:\s*fit-content/,
    'the 44px box must not span the card and become an invisible full-width target');
  // The compaction is margin-only: the tap target itself is never shrunk.
  assert.ok(!/min-height/.test(modifier), 'the 44px minimum is not overridden');

  // Two actions in the card, and only ONE of them is a filled slab.
  assert.strictEqual((hero.match(/mm-hero-cta/g) || []).length, 1, 'one primary CTA');
  assert.ok(!/mm-hero-cta[^"]*" id="todayAlt"/.test(hero), 'the alternate is not a second CTA');
});

test('hero: the alternate is clearly secondary but never looks disabled', () => {
  const base = (HOME_CSS.match(/\.home-action\s*\{([^}]*)\}/) || [])[1] || '';
  assert.match(base, /color:\s*var\(--mm-text-secondary\)/, 'the readable secondary tier, not the muted one');
  assert.ok(!/opacity|--mm-accent\b/.test(base), 'not dimmed, not accented');
  const cta = (SHELL.match(/\.mm-hero-cta\s*\{([^}]*)\}/) || [])[1] || '';
  const px = (css) => Number(css.match(/font-size:\s*(\d+)px/)[1]);
  assert.ok(px(cta) > px(base), 'smaller than the primary action');
  assert.match(cta, /background:\s*var\(--mm-accent\)/, 'only the CTA carries the accent');
  // Complete state: no CTA, so the lone action lines up with the title.
  assert.match(HOME, /cta\.hidden = true;/);
  assert.match(HOME_CSS, /\.mm-hero-cta\[hidden\] \+ \.home-action--hero\s*\{\s*margin-left:\s*0/);
});

test('hero: the alternate action keeps its exact existing behaviour', () => {
  // Same element, same handler, same destinations — this refinement moved it
  // and renamed one label; it did not touch what it does.
  assert.match(HOME, /alt\.onclick = t\.secondary\.action === 'discard'\s*\?\s*discardSession/,
    'discard still routes to discardSession');
  assert.match(HOME, /window\.location\.href = t\.secondary\.href;/,
    'every other state still navigates to the model href');
  assert.match(HOME, /if \(t\.secondary\) \{[\s\S]{0,320}?alt\.hidden = true;/,
    'and it still hides when the state has no alternate');

  const DM = require('./dashboard-model.js');
  const start = DM.buildToday({
    snapshot: { training: {} },
    program: { sessionLabel: 'Upper Body', href: 'workout.html?program=x' },
  });
  assert.strictEqual(start.secondary.href, 'workout.html', 'destination unchanged');
  assert.strictEqual(start.secondary.label, 'Choose a different workout',
    'copy names the alternative to the session already proposed above it');
  // The no-program state proposes nothing, so "a different workout" would be
  // wrong there — that label is deliberately untouched.
  const choose = DM.buildToday({ snapshot: {}, program: { needsSelection: true } });
  assert.strictEqual(choose.secondary.label, 'Choose workout');
});

test('hero: ships no photography in V4', () => {
  assert.ok(!/mm-hero-media/.test(HOME_BODY), 'no image layer wired yet (that is V5)');
  assert.ok(!/\.(jpe?g|png|webp|avif)/i.test(HOME_BODY.replace(/logow\.png/g, '')),
    'no image asset referenced in the hero');
});

test('hero: fabricates no session metadata', () => {
  assert.ok(!/exercises<|exerciseCount|~\d+\s*min|duration/i.test(HOME_BODY),
    'no exercise count or duration — neither is available without a new request');
});

test('hero: long titles are handled by the primitive, not truncated on Home', () => {
  assert.match(SHELL, /\.mm-hero-title\s*\{[^}]*overflow-wrap:\s*anywhere/);
  assert.ok(!/text-overflow:\s*ellipsis/.test(HOME_CSS), 'Home truncates nothing');
});

/* ── 4 · This Week ──────────────────────────────────────────────────────── */

test('week: the strip is the shared primitive', () => {
  assert.match(HOME_BODY, /<div class="mm-daystrip" id="weekStrip"/);
});

test('week: the count and the strip share one source', () => {
  // Both come from model.week, which reads snapshot.training.week.
  assert.match(HOME, /renderWeek\(model\.week\)/);
  assert.match(HOME, /weekValue'\)\.textContent = w\.hasData \? w\.label/);
  assert.match(HOME, /\(w\.days \|\| \[\]\)\.map/);
  // The date in each circle is read from the same day, never recomputed.
  assert.match(HOME, /dayOfMonth\(d\.date\)/);
});

test('week: the duplicated horizontal progress bar is gone', () => {
  // The count says how many, the strip says which days — a bar restated the
  // same number a third time and was the only duplicated indicator on Home.
  assert.ok(!/weekMeter/.test(HOME), 'no weekly meter element or wiring remains');
  assert.ok(!/aria-label="Weekly training progress"/.test(HOME),
    'and no orphaned progressbar role is left behind');
  // Nutrition's macros own the only meters on the page.
  assert.ok(!/class="mm-meter"/.test(HOME_BODY), 'no static meter markup outside rendered nutrition');
});

test('week: every day state survived the bar removal', () => {
  // The strip was already the stronger of the two indicators; nothing about
  // distinguishing today / completed / neutral may weaken.
  assert.match(HOME, /d\.completed \? ' is-done' : ''/);
  assert.match(HOME, /d\.isToday \? ' is-today' : ''/);
  assert.match(HOME, /\(d\.isToday \? 'today, ' : ''\) \+ \(d\.completed \? 'completed' : 'not completed'\)/);
  // The count remains, including the honest no-target form.
  assert.match(HOME, /weekValue'\)\.textContent = w\.hasData \? w\.label : '—'/);
  const DM = require('./dashboard-model.js');
  const withTarget = DM.buildWeek({ snapshot: { training: { week: { days: [], completed: 1, planned: 3 } } } });
  assert.strictEqual(withTarget.label, '1 of 3 workouts');
});

test('week: the row containing the strip is still a real tap target', () => {
  assert.match(HOME_BODY, /<a class="home-row" href="workout-history\.html">/);
  const dot = (SHELL.match(/\.mm-day-dot\s*\{([^}]*)\}/) || [])[1] || '';
  const day = (SHELL.match(/\.mm-day\s*\{([^}]*)\}/) || [])[1] || '';
  const label = (SHELL.match(/\.mm-day-label\s*\{([^}]*)\}/) || [])[1] || '';
  const px = (css, re) => Number((css.match(re) || [])[1] || 0);
  assert.match(dot, /aspect-ratio:\s*1/, 'circles stay round as they shrink');
  // Narrowest supported phone: 320px less 32px of page padding and six gaps.
  const circle = Math.min(px(dot, /max-width:\s*(\d+)px/), (320 - 32 - 6 * 4) / 7);
  const height = circle + px(day, /gap:\s*(\d+)px/) + px(label, /font-size:\s*(\d+)px/);
  assert.ok(height >= 44, `the week row measures ~${Math.round(height)}px at 320px`);
});

/* ── 5 · Nutrition ──────────────────────────────────────────────────────── */

test('nutrition: calories lead and three macros share the shell meter', () => {
  assert.match(HOME, /class="home-cal-value">' \+ n\.consumed\.toLocaleString\(\)/, 'eaten leads');
  for (const id of ['nutProMeter', 'nutCarbMeter', 'nutFatMeter']) assert.ok(HOME.includes(id), id);
  assert.match(HOME, /'<div class="mm-meter" id="' \+ id \+ '" role="progressbar"/, 'the shared primitive');
});

test('nutrition: the calorie number never outranks the page or workout title', () => {
  const px = (sel) => Number(HOME_CSS.match(new RegExp('\\' + sel + '\\s*\\{[^}]*font-size:\\s*(\\d+)px'))[1]);
  assert.ok(px('.home-title') > px('.home-cal-value'));
  assert.ok(px('.home-cal-value') > px('.home-metric-value'), 'calories lead the macros');
  assert.match(SHELL, /\.mm-hero-title\s*\{[^}]*clamp\(34px/);
});

/* ── Progress colouring: every bar on Home is progress, so green ──────────────── */

test('nutrition: progress bars are green and red stays with actions', () => {
  // Owner decision 2026-12-28. Nutrition keeps its own colours until its redesign.
  assert.match(HOME, /setMeter\(m\[0\], m\[2\]\.pct, 'success'\)/);
  assert.match(SHELL, /\.mm-meter--success \.mm-meter-fill\s*\{[^}]*background:\s*var\(--mm-success\)/);
  assert.ok(!/--mm-(carbs|fat|protein)\b/.test(SHELL), 'no per-macro colour tokens');
});

test('nutrition: over target is amber and also says "over"', () => {
  assert.match(HOME, /n\.over \? ' is-over' : ''/);
  assert.match(HOME, /n\.over \? ' kcal over' : ' kcal left'/);
  assert.match(HOME_CSS, /\.home-cal-left\.is-over\s*\{[^}]*color:\s*var\(--mm-warning\)/);
});

/* ── Day-marker state model ─────────────────────────────────────────────── */

test('day states: the outer ring belongs to today+completed alone', () => {
  const rules = [...SHELL.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(\.mm-day[^{]*)\{([^}]*)\}/g)];
  const ringed = rules.filter((r) => /box-shadow/.test(r[2])).map((r) => r[1].trim());
  assert.deepStrictEqual(ringed, ['.mm-day.is-today.is-done .mm-day-dot']);
});

test('day states: today-incomplete is one solid light circle at normal size', () => {
  const today = SHELL.match(/\.mm-day\.is-today \.mm-day-dot\s*\{([^}]*)\}/)[1];
  assert.match(today, /background:\s*var\(--mm-text\)/);
  assert.ok(!/width|height|scale/.test(today), 'same size as every other day');
});

test('day states: a completed day is a quiet green fill and a drawn check', () => {
  const done = SHELL.match(/\.mm-day\.is-done \.mm-day-dot\s*\{([^}]*)\}/)[1];
  assert.match(done, /background:\s*var\(--mm-success-soft\)/);
  assert.match(SHELL, /\.mm-day\.is-done \.mm-day-dot::after[^{]*\{[^}]*border-width:\s*0 2px 2px 0/);
  // The check pops only when a day BECOMES complete, never on an ordinary load.
  assert.match(HOME, /if \(d\.completed && weekShown && !weekShown\[d\.date\]\) cls \+= ' is-new';/);
});

test('day states: neutral days stay unmarked, and no failure state exists', () => {
  const base = SHELL.match(/\.mm-day-dot\s*\{([^}]*)\}/)[1];
  assert.match(base, /background:\s*var\(--mm-surface\)/, 'plain neutral circle');
  assert.ok(!/box-shadow|border:/.test(base), 'nothing marks a neutral day');
  assert.ok(!/is-missed|is-skipped|is-scheduled|is-planned|is-failed/.test(SHELL + HOME),
    'no missed/scheduled/failed day state exists anywhere');
});

test('day states: both meanings stay available without colour', () => {
  // Completed = a drawn check; today = an inverted circle or a ring. Screen readers get both.
  assert.match(HOME, /\(d\.isToday \? 'today, ' : ''\) \+ \(d\.completed \? 'completed' : 'not completed'\)/);
  assert.match(HOME, /d\.completed \? ' is-done' : ''/);
  assert.match(HOME, /d\.isToday \? ' is-today' : ''/);
});

test('nutrition: every real-world state is handled', () => {
  assert.match(HOME, /if \(!n\.hasData\)/, 'no data');
  assert.match(HOME, /if \(n\.hasTargets\)/, 'with and without a calorie target');
  assert.match(HOME, /if \(m\.target\)/, 'a macro bar needs a target');
  // Phase 4.3.5A: an unlogged day is no longer an early return — it renders the
  // ordinary structure at zero. The behavioural contract for that lives in
  // dashboard-zero-state.test.js; here we only pin that the bail-out is gone.
  assert.ok(!/if \(!n\.logged\)/.test(HOME),
    'nothing-logged no longer short-circuits the nutrition module');
  assert.ok(!/Nothing logged yet today/.test(HOME),
    'the message-only zero state is removed');
});

/* ── 6 · Coach Insight ──────────────────────────────────────────────────── */

test('insight: Focus was renamed to Coach Insight', () => {
  assert.match(HOME_BODY, /<div class="mm-insight-label">Coach Insight<\/div>/);
  assert.ok(!/>Focus</.test(HOME_BODY), 'the old Focus label is gone');
  assert.ok(!/id="focusRow"|class="focus"/.test(HOME_BODY), 'old Focus markup removed');
  assert.ok(!/\.focus\s*\{/.test(HOME_CSS), 'old Focus CSS removed');
});

test('insight: weekly training is expressed in WORKOUTS remaining, never days', () => {
  const DM = require('./dashboard-model.js');
  const week = (completed, planned) => DM.buildFocus({
    profile: {},
    snapshot: {
      weight: {}, nutrition: { today: {}, week: {} },
      training: { streak: 0, thisWeekCount: completed,
        week: { days: [], completed, planned } },
    },
    hourOfDay: 10,
  });

  // Plural and singular, straight from the real completed/planned values.
  assert.strictEqual(week(0, 3).text, '3 workouts to hit your weekly goal.');
  assert.strictEqual(week(1, 3).text, '2 workouts to hit your weekly goal.');
  assert.strictEqual(week(2, 3).text, '1 workout to hit your weekly goal.');
  assert.strictEqual(week(0, 1).text, '1 workout to hit your weekly goal.');

  const f = week(1, 3);
  assert.strictEqual(f.id, 'week-remaining');
  assert.strictEqual(f.severity, undefined, 'being mid-week is not a warning');
  // Must never imply the remaining CALENDAR days are training days.
  assert.ok(!/day|days/i.test(f.text),
    'no day-counting — the product has no per-weekday schedule to promise');
  assert.ok(!/missed|behind|failed|should/i.test(f.text), 'no scolding');
});

test('insight: target met reads as a concise completion', () => {
  const DM = require('./dashboard-model.js');
  const met = (completed, planned) => DM.buildFocus({
    profile: {},
    snapshot: {
      weight: {}, nutrition: { today: {}, week: {} },
      training: { streak: 0, thisWeekCount: completed,
        week: { days: [], completed, planned } },
    },
    hourOfDay: 10,
  });
  assert.strictEqual(met(3, 3).text, 'Weekly training goal complete.');
  assert.strictEqual(met(3, 3).id, 'week-complete');
  assert.strictEqual(met(5, 3).text, 'Weekly training goal complete.',
    'exceeding the target still reads as complete, not as a new number');
  assert.ok(met(3, 3).text.length <= 40, 'stays concise');
});

test('insight: with no declared weekly target the rule stays silent', () => {
  const DM = require('./dashboard-model.js');
  const f = DM.buildFocus({
    profile: {},
    snapshot: {
      weight: {}, nutrition: { today: {}, week: {} },
      training: { streak: 0, thisWeekCount: 2,
        week: { days: [], completed: 2, planned: null } },
    },
    hourOfDay: 10,
  });
  // No target → no goal to count toward. Nothing else qualifies here either,
  // so the surface hides rather than inventing a denominator or filler.
  assert.strictEqual(f, null);
});

test('insight: hides cleanly when there is no evidence-backed insight', () => {
  assert.match(HOME_BODY, /<section class="mm-insight" id="insightRow" hidden>/,
    'starts hidden');
  assert.match(HOME, /if \(!f\) \{ el\.hidden = true; return; \}/,
    'a null insight hides the whole surface rather than rendering an empty box');
});

test('insight: stays one line with an optional action — never a paragraph', () => {
  assert.match(HOME_BODY, /<p class="mm-insight-text" id="insightText"><\/p>/);
  assert.match(HOME_BODY, /class="mm-insight-action" id="insightAction" hidden/);
  assert.match(HOME, /insightText'\)\.textContent = f\.text/, 'text is set as plain text');
  // No AI framing in anything the user can see (comments are not copy).
  const visible = HOME_BODY.replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!/\bAI\b|artificial intelligence/i.test(visible),
    'the surface never claims to be AI');
});

test('insight: default treatment is the accent, warning is reserved', () => {
  assert.match(HOME, /f\.severity \? ' mm-insight--' \+ f\.severity : ''/,
    'styling follows an explicit model severity, not a coarse tone');
  assert.match(SHELL, /\.mm-insight-icon\s*\{[^}]*color:\s*var\(--mm-accent-bright\)/,
    'the default icon is the theme accent');

  // Only exceeding a target the user set is semantic. Everything else is a
  // routine nudge and must render in the accent.
  const DM = require('./dashboard-model.js');
  const base = {
    profile: { target_calories: 2500, protein_target: 160 },
    snapshot: {
      weight: {}, bodyFat: {}, waist: {},
      nutrition: { today: { calories: 3000, protein: 200 }, week: { daysLogged: 6 } },
      training: { trainedToday: false, streak: 0, thisWeekCount: 0 },
    },
    hourOfDay: 20,
  };
  assert.strictEqual(DM.buildFocus(base).severity, 'warning', 'over target is a warning');

  const nudge = JSON.parse(JSON.stringify(base));
  nudge.snapshot.nutrition.today = { calories: 1200, protein: 120 };
  nudge.snapshot.nutrition.week = { daysLogged: 1 };
  const f = DM.buildFocus(nudge);
  assert.ok(f, 'a nudge insight exists');
  assert.strictEqual(f.severity, undefined, 'a routine nudge carries no severity');
});

/* ── 6b · V4 polish ─────────────────────────────────────────────────────── */

test('actions: Log food sits in the Nutrition card without nesting links', () => {
  const card = HOME_BODY.match(/<section class="mm-card" aria-labelledby="nutTitle">[\s\S]*?<\/section>/)[0];
  assert.match(card, /<\/a><\/h2>\s*<a class="mm-pill" href="nutrition\.html#quicklog">Log food<\/a>/,
    'a sibling of the card link, never inside it');
  assert.ok(card.indexOf('Log food') < card.indexOf('id="nutBody"'), 'reachable before the numbers');
});

test('actions: the two logging actions share one control', () => {
  assert.strictEqual((HOME_BODY.match(/class="mm-pill"/g) || []).length, 2, 'Log food and Log weight');
  assert.ok(!/\.mm-pill/.test(HOME_CSS), 'Home does not restyle it');
  assert.match(HOME_BODY, /<a class="mm-pill" href="nutrition\.html#quicklog">Log food<\/a>/);
  assert.match(HOME_BODY, /<button class="mm-pill" id="logWeightBtn" onclick="wlOpenModal\(\)">Log weight<\/button>/);
});

test('actions: creation and navigation are two distinct visual languages', () => {
  // A plus means "add something"; a chevron means "go and look". Mixing them
  // would make Home's two jobs — status and logging — read as one.
  const nav = (HOME_CSS.match(/\.home-action\s*\{([^}]*)\}/) || [])[1] || '';
  assert.match(SHELL, /\.mm-pill::before\s*\{[^}]*mask:\s*var\(--mm-icon-plus\)/, 'logging carries a plus');
  assert.match(SHELL, /\.mm-card-link::after\s*\{[^}]*mask:\s*var\(--mm-icon-chevron\)/, 'navigation carries a chevron');
  assert.match(HOME_CSS, /\.home-action::after\s*\{[^}]*content:\s*'›'/);
  assert.ok(!/background:\s*var\(--mm-accent\)/.test(nav), 'a text action has no accent fill');
  assert.match(nav, /min-height:\s*44px/, 'and is still a real tap target');
  // The alternate-workout label is supplied by the model, so the element is
  // what carries the language — it must remain a .home-action, never a pill.
  assert.match(HOME_BODY, /class="home-action home-action--hero" id="todayAlt"/,
    'Choose a different workout stays a navigation action');
  const DM = require('./dashboard-model.js');
  assert.strictEqual(
    DM.buildToday({ snapshot: {}, program: { sessionLabel: 'X', href: 'workout.html?p' } })
      .secondary.label,
    'Choose a different workout', 'and its label is unchanged');
  // Coach Insight is untouched and keeps its own action treatment.
  assert.match(HOME_BODY, /class="mm-insight-action" id="insightAction"/);
  assert.match(SHELL, /\.mm-insight-action::after\s*\{[^}]*content:\s*'›'/);
});

test('polish: Log food opens the EXISTING nutrition flow, not a new one', () => {
  const nutrition = read('nutrition.html');
  // Renaming the presentation must not turn the shortcut into plain navigation
  // to the top of Nutrition — the hash is what triggers scroll-and-focus.
  assert.match(HOME_BODY, /href="nutrition\.html#quicklog"/, 'still the deep link');
  assert.match(nutrition, /function focusQuickLogFromHash\(\)/);
  assert.match(nutrition, /window\.location\.hash !== '#quicklog'/);
  assert.match(nutrition, /getElementById\('aiLogInput'\)/,
    'it targets the existing Quick Log field');
  assert.match(nutrition, /\.focus\(/, 'and focuses it, so typing can start immediately');
  assert.match(nutrition, /<form class="ai-log-row" onsubmit="aiQuickLog\(event\)">/,
    'the original Quick Log form is untouched');
  // No second logging implementation anywhere on Home.
  assert.ok(!/aiQuickLog|aiLogInput|food_logs|nuSaveLog/.test(HOME),
    'Home implements no logging of its own');
});

test('actions: Log weight invokes the shared weight-entry flow, not a copy', () => {
  // weight.js is the one owner of the Log/Edit Weight modal, and Home already
  // used it — this pass changed the label, never the flow.
  assert.match(HOME_BODY, /id="logWeightBtn" onclick="wlOpenModal\(\)"/);
  const weight = read('weight.js');
  assert.match(weight, /One source of truth for body-weight queries/);
  assert.match(weight, /function wlOpenModal\(/);
  assert.match(HOME, /document\.getElementById\('weightModalMount'\)\.innerHTML = wlModalMarkup\(\);/,
    'Home mounts the shared modal markup rather than defining its own');

  // Home must own no part of weight persistence, validation or formatting.
  // Comments are prose, not implementation — strip them before checking.
  const homeCode = HOME.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const owned of ['body_weight_logs', 'wlUpsert', 'wlSave(', 'wlSyncProfileWeight',
    'upsert(', 'onConflict']) {
    assert.ok(!homeCode.includes(owned), `${owned} belongs to weight.js, not Home`);
  }
  assert.match(weight, /async function wlSave\(/, 'saving still lives in weight.js');
  assert.match(HOME, /window\.onWeightSaved = async function/,
    'Home only supplies the refresh hook weight.js calls back into');
});

test('actions: the model still knows the destination, even unrendered on Home', () => {
  // Removing the link is a PRESENTATION change: the view-model keeps `href`
  // for any future consumer, and the nav still routes there.
  const DM = require('./dashboard-model.js');
  assert.strictEqual(DM.buildProgress({ snapshot: { weight: { current: 200 } } }).href,
    'weight-history.html');
  assert.strictEqual(DM.buildProgress({ snapshot: {} }).href, 'weight-history.html',
    'including in the empty state');
  assert.match(read('app-nav.js'), /id: 'progress',[\s\S]{0,120}?href: 'weight-history\.html'/);
});

test('polish: the page starts without a dead band under the header', () => {
  // The hero now leads directly, so it is that element — not a section header —
  // which must carry no top margin. The primitive owns no margin at all.
  const hero = (SHELL.match(/\.mm-hero\s*\{([^}]*)\}/) || [])[1] || '';
  assert.ok(!/margin/.test(hero), 'the hero adds no top margin of its own');
  // The shell keeps its first-section rule for any page that DOES open with a
  // section header (`:first-child` alone silently fails behind a hidden h1).
  assert.match(SHELL,
    /\.mm-section:first-child,\s*\.mm-visually-hidden \+ \.mm-section\s*\{\s*margin-top:\s*0/);
  // Only the container's own padding separates the header from the card.
  assert.match(HOME_CSS, /\.container\s*\{[^}]*padding:\s*24px 16px/);
});

test('hero: one full-width primary action on the accent wash', () => {
  const cta = (SHELL.match(/\.mm-hero-cta\s*\{([^}]*)\}/) || [])[1] || '';
  assert.match(cta, /width:\s*100%/);
  assert.match(cta, /'Barlow'/, 'button text is Barlow');
  assert.ok(!/text-transform:\s*uppercase/.test(cta), 'sentence case, per the approved direction');
  assert.match(cta, /linear-gradient\([^;]*var\(--mm-accent\)/, 'the finish is made from the accent');
  assert.match(SHELL, /\.mm-hero::before\s*\{[^}]*radial-gradient/, 'the accent wash survives');
});

test('polish: Coach Insight is compact without losing anything it carries', () => {
  const insight = (SHELL.match(/\.mm-insight\s*\{([^}]*)\}/) || [])[1] || '';
  const pad = insight.match(/padding:\s*(\d+)px (\d+)px/);
  assert.ok(pad, 'the insight declares its padding');
  assert.ok(Number(pad[1]) < 14 && Number(pad[1]) >= 10,
    `vertical padding trimmed to ${pad[1]}px — compact, not cramped`);

  // Every part of the surface survives: label, icon, text and action.
  assert.match(HOME_BODY, /<div class="mm-insight-label">Coach Insight<\/div>/);
  assert.match(HOME_BODY, /class="mm-insight-icon"[\s\S]{0,240}?<svg/, 'the icon remains');
  assert.match(HOME_BODY, /<p class="mm-insight-text" id="insightText">/);
  assert.match(HOME_BODY, /class="mm-insight-action" id="insightAction"/);
  assert.ok(!/toast|banner/i.test(HOME_BODY.match(/<section class="mm-insight"[\s\S]*?<\/section>/)[0]),
    'it is still a surface on the page, not a transient toast');

  // The height came out of CHROME, never out of the tap target.
  const action = (SHELL.match(/\.mm-insight-action\s*\{([^}]*)\}/) || [])[1] || '';
  assert.match(action, /min-height:\s*44px/, 'the action is still 44px');
  const negatives = [...action.matchAll(/-(\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(negatives.length && Math.max(...negatives) < 44,
    'margins absorb dead space but can never collapse the target itself');
});

test('polish: meters read as empty at zero and stay visible just above it', () => {
  assert.match(SHELL, /\.mm-meter\s*\{[^}]*--mm-meter-height:\s*6px/);
  assert.match(SHELL, /\.mm-meter-fill\s*\{[^}]*min-width:\s*var\(--mm-meter-height\)/,
    'a tiny value renders as a deliberate pill, not a clipped speck');
  assert.match(SHELL, /\.mm-meter\[data-empty="true"\] \.mm-meter-fill[^{]*\{[^}]*display:\s*none/);
  // Zero is hidden outright rather than floored up to the visibility minimum.
  assert.match(HOME, /if \(p === 0\) el\.setAttribute\('data-empty', 'true'\);/);
  assert.match(HOME, /else el\.removeAttribute\('data-empty'\);/);
  // aria-valuenow stays exact regardless of the visual floor.
  assert.match(HOME, /setAttribute\('aria-valuenow', String\(p\)\)/);
});

test('polish: neutral days stay neutral — nothing reads as missed or scheduled', () => {
  // Past days with no workout get NO extra class at all: same neutral circle.
  assert.match(HOME, /d\.completed \? ' is-done' : ''/);
  assert.match(HOME, /d\.isToday \? ' is-today' : ''/);
  assert.ok(!/is-missed|is-skipped|is-scheduled|is-planned/.test(HOME + SHELL),
    'no missed/scheduled state exists in markup or styling');
  assert.ok(!/var\(--mm-danger\)|var\(--mm-warning\)/.test(SHELL.match(/\.mm-day[\s\S]*?\.mm-insight/)[0]),
    'no day state uses a semantic alarm colour');
});

/* ── 7 · Progress + what left Home ──────────────────────────────────────── */

test('weight: the reading leads and the trend line supports it', () => {
  const structure = HOME_BODY.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
  assert.match(structure,
    /<div class="home-weightstack"> <span class="home-weight" id="progValue">[^<]*<\/span> <span class="home-trend" id="progTrend"><\/span> <\/div> <div class="home-spark" id="progSpark" hidden><\/div>/);
  const size = (sel) => Number(HOME_CSS.match(new RegExp('\\' + sel + '\\s*\\{[^}]*font-size:\\s*(\\d+)px'))[1]);
  assert.ok(size('.home-weight') > size('.home-trend'), 'weight outranks the change');
  const spark = HOME_CSS.match(/\.home-spark\s*\{([^}]*)\}/)[1];
  assert.match(spark, /flex:\s*1 1 0/, 'the line takes what the reading leaves');
  assert.match(spark, /max-width:\s*\d+px/);
  assert.match(spark, /color:\s*var\(--mm-trend\)/, 'same colour as the Progress chart');
});

test('weight: Home draws the shared chart in its sparkline form', () => {
  assert.match(HOME, /wlChartSVG\(series, HOME_SPARK\)/, 'Home calls the shared renderer');
  assert.match(read('weight-history.html'), /wlChartSVG\(/, 'Progress calls the same one');
  const opts = (HOME.match(/var HOME_SPARK = \{([\s\S]*?)\};/) || [])[1] || '';
  assert.match(opts, /sparkline:\s*true/);
  for (const forbidden of ['yField', 'slice', 'filter', 'map', 'sort', 'Math.']) {
    assert.ok(!opts.includes(forbidden), `presentation only, no data change via ${forbidden}`);
  }
  // The renderer's own defaults are the full chart, so Progress is unaffected.
  const W = read('weight.js');
  assert.match(W, /var w = opts\.width \|\| 640, h = opts\.height \|\| 200;/);
  assert.match(W, /var pad = opts\.pad != null \? opts\.pad : 30;/);
  assert.match(W, /var labelSize = opts\.labelSize \|\| 11;/);
  assert.match(W, /var dotR = opts\.dotRadius != null \? opts\.dotRadius : 2\.6;/);
  assert.match(W, /var strokeW = opts\.strokeWidth != null \? opts\.strokeWidth : 2\.5;/);
});

test('weight: the sparkline is the same line as the full chart, minus its surroundings', () => {
  const WJS = require('./weight.js');
  const rows = [['2026-12-01', 203], ['2026-12-05', 204.4], ['2026-12-14', 207]]
    .map(([logged_on, weight_lbs]) => ({ logged_on, weight_lbs }));
  const box = { width: 128, height: 44, pad: 6, dotRadius: 4.5 };
  const spark = WJS.wlChartSVG(rows, { ...box, sparkline: true });
  const full = WJS.wlChartSVG(rows, box);
  const line = (svg) => svg.match(/<path d="([^"]+)" fill="none"/)[1];
  assert.strictEqual(line(spark), line(full), 'identical coordinates');
  assert.strictEqual((spark.match(/<circle /g) || []).length, 1, 'only the latest weigh-in is marked');
  assert.ok(!/<text|linearGradient/.test(spark), 'no labels and no fill');
  assert.match(spark, /aria-hidden="true"/, 'decorative: the words beside it carry the meaning');
  assert.ok(!/#[0-9A-F]{6}/i.test(spark), 'colour comes from currentColor');
  assert.strictEqual(WJS.wlChartSVG(rows.slice(0, 1), { ...box, sparkline: true }), '', 'one point is not a trend');
});

test('weight: the compact chart keeps every feature of the full chart', () => {
  const WJS = require('./weight.js');
  const day = (n) => {
    const d = new Date(); d.setDate(d.getDate() - n);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const rows = [day(24), day(17), day(9), day(2)].map((logged_on, i) =>
    ({ logged_on, weight_lbs: 214.6 - i * 1.1 }));
  const compact = WJS.wlChartSVG(rows, { width: 280, height: 124, pad: 34,
    labelSize: 13, dotRadius: 3.4, gradId: 'compactGrad', decorative: true });
  const full = WJS.wlChartSVG(rows);

  for (const [feature, re] of [
    ['trend line', /<path d="M[^"]+" fill="none" stroke="currentColor"/],
    ['area fill', /<path d="[^"]+" fill="url\(#/],
    ['gradient', /<linearGradient/],
    ['entry markers', /<circle /],
  ]) {
    assert.match(compact, re, `compact keeps the ${feature}`);
    assert.match(full, re, `full has the ${feature}`);
  }
  // One marker per real weigh-in, in both sizes — nothing added or dropped.
  const dots = (s) => (s.match(/<circle /g) || []).length;
  assert.strictEqual(dots(compact), rows.length);
  assert.strictEqual(dots(compact), dots(full));

  // Labels are DERIVED from the data, never hard-coded, in both sizes.
  const hi = Math.max(...rows.map((r) => r.weight_lbs));
  const lo = Math.min(...rows.map((r) => r.weight_lbs));
  for (const svg of [compact, full]) {
    assert.ok(svg.includes('>' + WJS.wlRound1(hi) + '<'), 'high weight label');
    assert.ok(svg.includes('>' + WJS.wlRound1(lo) + '<'), 'low weight label');
    assert.ok(svg.includes('>' + WJS.wlFmtDate(rows[0].logged_on) + '<'), 'earliest date');
    assert.ok(svg.includes('>' + WJS.wlFmtDate(rows[rows.length - 1].logged_on) + '<'), 'latest date');
  }

  // Compact labels are LARGER than a proportional shrink would give. The full
  // chart is 640 wide at 11px; shrunk to 280 that would be under 5px.
  assert.match(compact, /font-size="13"/);
  assert.match(full, /font-size="11"/);
  assert.ok(13 > 11 * (280 / 640), 'compact type is deliberately not scaled down');

  // The two label rows never collide: pad must clear both offsets.
  const below = Math.round(13 * 14 / 11), bottom = Math.round(13 * 8 / 11);
  assert.ok(34 > below + bottom, `pad 34 must exceed ${below} + ${bottom}`);

  // Theme-aware in both: no baked brand literal anywhere in the output.
  for (const svg of [compact, full]) {
    assert.ok(!/#B1121B|rgba\(177/.test(svg), 'colour comes from currentColor');
    assert.match(svg, /stroke="currentColor"/);
  }
});

test('weight: the full Progress chart did not regress', () => {
  // The colour comes from the page through currentColor.
  const page = read('weight-history.html');
  assert.match(page, /\.chart-card\s*\{[^}]*color:\s*var\(--mm-trend\)/,
    'the card supplies the chart colour from the trend category token');
  assert.match(SHELL, /--mm-trend:\s*#[0-9A-Fa-f]{6}/, 'a literal category colour');
  // Progress 2.0 draws at the card's real width so labels keep their true size;
  // a fixed width here would shrink them again on a phone.
  assert.match(page, /var svg = wlChartSVG\(logs, \{ axis: true, width: chartWidth\(wrap\)/, 'weight chart: measured width');
  assert.ok(!/wlChartSVG\([^;]*width: \d/.test(page), 'no fixed width crept in');
  assert.match(page, /wlChartSVG\(bfLogs, \{ yField: 'body_fat_pct'/, 'body-fat chart unchanged');
  // Measurements moved to the body map's inspectable graph: also the real width, also the trend colour.
  assert.match(read('body-chart.js'), /W = plot\.clientWidth/, 'measurement chart: measured width');
  assert.match(read('body-progress.css'), /\.bp-curve \{[^}]*stroke: var\(--mm-trend\)/);
});

test('progress: weight direction is never coloured good or bad', () => {
  // Losing weight is not universally good and gaining is not universally bad —
  // it depends on whether the user is cutting, maintaining or bulking, and
  // nothing on Home knows that. Colouring it would be an unsupported judgement.
  const trend = (HOME_CSS.match(/\.home-trend\s*\{([^}]*)\}/) || [])[1] || '';
  assert.match(trend, /color:\s*var\(--mm-text-secondary\)/, 'neutral text colour');
  assert.ok(!/\.home-trend\.(down|up)\s*\{/.test(HOME_CSS),
    'no direction-keyed colour rule may exist');
  assert.ok(!/--mm-success|--mm-danger|--mm-warning/.test(
    HOME_CSS.slice(HOME_CSS.indexOf('.home-trend'), HOME_CSS.indexOf('.home-spark {'))),
    'no semantic colour anywhere in the trend treatment');
  // weight.js states the same rule for its own delta pill — Home now agrees.
  assert.match(read('weight.js'), /Neutral by design/);
});

test('weight: the card is an accessible navigation target, the drawing is not', () => {
  const render = (HOME.match(/function renderSparkline[\s\S]*?\n  \}/) || [''])[0];
  assert.ok(render.length, 'renderSparkline exists');
  for (const attr of ['href', 'onclick', 'tabindex', 'role=', '<svg', '<path', 'viewBox', 'toFixed', 'logged_on']) {
    assert.ok(!render.includes(attr), `Home emits no ${attr} of its own`);
  }
  assert.match(render, /el\.hidden = !el\.innerHTML;/, 'nothing to draw leaves no gap');
});

test('weight: the card opens the EXISTING Trend chart, adding no new page', () => {
  const page = read('weight-history.html');
  // #chartWrap already existed as the container renderChart() fills — no new
  // target was invented, and the section itself is untouched.
  assert.match(page, /<div id="chartWrap"><\/div>/, 'the existing container is the anchor');
  assert.match(page, /wrap\.innerHTML = '<div class="section-label">Trend<\/div><div class="chart-card">' \+ svg/,
    'the Trend section renders exactly as before');
  // The only addition is a scroll that waits for the chart to exist, because a
  // plain anchor would jump to an empty div.
  assert.match(page, /function scrollToTrendFromHash\(\)/);
  assert.match(page, /window\.location\.hash !== '#chartWrap'/);
  assert.match(page, /if \(!el \|\| !el\.firstChild\) return;/, 'never scrolls to an empty container');
  assert.match(page, /await refresh\(\);\s*\n\s*scrollToTrendFromHash\(\);/, 'called after render');

  // Entering Progress normally is unaffected: the handler is a no-op without
  // the hash, and nothing else about the page changed.
  assert.ok(!/scrollToTrendFromHash/.test(page.replace(/function scrollToTrendFromHash[\s\S]*?\n  \}/, '')
    .replace(/scrollToTrendFromHash\(\);/, '')), 'exactly one definition and one call site');
});

test('progress: with a real trend, the change states its own window', () => {
  assert.match(HOME, /valueEl\.hidden = false;\s*valueEl\.innerHTML = esc\(p\.current\.toFixed\(1\)\)/);
  assert.match(HOME, /Math\.abs\(p\.change30\)/, 'the signed 30-day change is rendered');
  assert.match(HOME, /<span class="muted">this month<\/span>/,
    'the window is named, so the number is never an unlabelled delta');
  // The arrow is decorative; direction is also spoken, since "↓" announces badly.
  assert.match(HOME, /<span aria-hidden="true">' \+ arrow \+ '<\/span>/);
  assert.match(HOME, /var spoken = p\.direction === 'down' \? 'Down'/);
  assert.match(HOME, /<span class="mm-visually-hidden">' \+ spoken/);
});

test('progress: with no trend, nothing marks where one would go', () => {
  assert.match(HOME, /if \(p\.change30 == null\)[\s\S]{0,240}?trendEl\.textContent = '';/,
    'a single weigh-in produces no trend text');
  assert.match(HOME_CSS, /\.home-trend:empty\s*\{[^}]*display:\s*none/,
    'and the empty element collapses rather than leaving a gap');
  // Nothing is invented to fill the space.
  const body = (HOME.match(/function renderProgress[\s\S]*?\n  \}/) || [''])[0]
    .replace(/this month/g, '').replace(/No change,/g, '');
  assert.ok(!/n\/a|0 lb this month/i.test(body), 'no placeholder trend is fabricated');
});

test('progress: with no weight at all, the state is honest and still actionable', () => {
  assert.match(HOME, /if \(!p\.hasData\)[\s\S]{0,320}?valueEl\.hidden = true;/,
    'the weight element is hidden rather than showing a lone em dash');
  assert.match(HOME, /No weigh-ins yet/, 'the empty state says so plainly');
  // With the row grouped from the left, the empty message simply leads it —
  // no special-case realignment is needed any more.
  assert.match(HOME, /trendEl\.className = 'home-trend';/);
  // The action is outside that branch, so it always remains available.
  const body = (HOME.match(/function renderProgress[\s\S]*?\n  \}/) || [''])[0];
  assert.ok(!/logWeightBtn/.test(body), 'Log weight is never hidden or disabled');
  assert.match(HOME_BODY, /id="logWeightBtn" onclick="wlOpenModal\(\)"/);
});

test('progress: cannot overflow at narrow widths or large values', () => {
  const row = (HOME_CSS.match(/\.home-progress\s*\{([^}]*)\}/) || [])[1] || '';
  assert.match(HOME_CSS, /\.home-weightstack\s*\{[^}]*min-width:\s*0/, 'the change line may wrap');
  assert.match(HOME_CSS, /\.home-spark svg\s*\{[^}]*width:\s*100%/, 'and the line shrinks with its column');
  const weight = (HOME_CSS.match(/\.home-weight\s*\{([^}]*)\}/) || [])[1] || '';
  assert.match(weight, /white-space:\s*nowrap/, 'the value itself never breaks mid-number');
  assert.ok(!/width:\s*\d+px/.test(row), 'no fixed widths to overflow');
});

test('progress: a trend is shown only when real data supports it', () => {
  assert.match(HOME, /if \(p\.change30 == null\)[\s\S]{0,220}?textContent = '';/,
    'one weigh-in is not a trend — nothing is invented');
  assert.match(HOME, /No weigh-ins yet/, 'honest empty state');
});

test('home: Profile has no content action, but the avatar remains', () => {
  // The large Profile button is gone from the page content…
  assert.ok(!/href="profile\.html">\s*Profile\s*</.test(HOME_BODY),
    'no Profile action in Home content');
  const bodyProfileLinks = (HOME_BODY.match(/profile\.html/g) || []).length;
  assert.strictEqual(bodyProfileLinks, 0, 'Home content links to Profile zero times');
  // …and the header avatar is still the entry point.
  assert.match(HOME, /class="header-profile" href="profile\.html" aria-label="Profile and settings"/);
});

/* ── 8 · Theme, mobile and protected contracts ──────────────────────────── */

test('home: no component hard-codes the accent', () => {
  const code = HOME.replace(/\/\*[\s\S]*?\*\//g, '');
  const hits = (code.match(/#B1121B/gi) || []).length;
  const fallback = (code.match(/--red:\s*#B1121B/gi) || []).length;
  assert.strictEqual(hits - fallback, 0, 'only the :root fallback may name the red');
  assert.ok(!/var\(--red\)|var\(--green\)|var\(--amber\)/.test(code),
    'legacy colour names are not consumed');
});

test('home: interactive targets clear 44px', () => {
  for (const [sel, min] of [['.home-action', 44], ['.modal-close', 44], ['.field-group input', 44], ['.btn-calc', 48]]) {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const body = (HOME_CSS.match(new RegExp(esc + '\\s*\\{([^}]*)\\}')) || [])[1] || '';
    assert.ok(body.length, `${sel} has a rule`);
    // Either an explicit minimum, or a fixed dimension at/above the floor.
    const ok = new RegExp('min-(height|width):\\s*(\\d+)px').test(body)
      ? Number(body.match(/min-(?:height|width):\s*(\d+)px/)[1]) >= min
      : /(^|;|\s)height:\s*(\d+)px/.test(body) &&
        Number(body.match(/(?:^|;|\s)height:\s*(\d+)px/)[1]) >= min;
    assert.ok(ok, `${sel} must be at least ${min}px`);
  }
  const avatar = HOME_CSS.match(/\.header-profile\s*\{[^}]*height:\s*(\d+)px/)[1];
  const extend = HOME_CSS.match(/\.header-profile::after\s*\{[^}]*inset:\s*-(\d+)px/)[1];
  assert.ok(+avatar + 2 * extend >= 44, 'the initials button extends its target past the circle');
  assert.match(SHELL, /\.mm-hero-cta\s*\{[^}]*min-height:\s*54px/);
  assert.match(SHELL, /\.mm-insight-action\s*\{[^}]*min-height:\s*44px/);
});

test('home: bottom clearance and reduced motion are intact', () => {
  assert.match(HOME_CSS, /padding:\s*24px 16px calc\(24px \+ var\(--mm-bottom-clearance, 0px\)\)/);
  assert.match(HOME_CSS, /@media \(max-width: 480px\)[\s\S]{0,220}var\(--mm-bottom-clearance, 0px\)/);
  assert.match(HOME_CSS, /@media \(prefers-reduced-motion: reduce\)/);
});

test('home: the iOS form-control floor and PWA wiring are untouched', () => {
  assert.match(SHELL, /@media \(max-width: 480px\), \(pointer: coarse\)/);
  assert.match(SHELL, /font-size:\s*16px\s*!important/);
  const meta = (HOME.match(/<meta[^>]+name="viewport"[^>]*>/) || [''])[0];
  assert.ok(!/maximum-scale|user-scalable\s*=\s*no/.test(meta), 'pinch-zoom still enabled');
  for (const s of ['sw-register.js', 'pwa-install.js', 'pwa-install-ui.js',
    'pwa-install-register.js', 'app-nav.js', 'mm-press.js']) {
    assert.ok(HOME.includes(s), `${s} still loaded`);
  }
  assert.match(HOME, /<div id="appNavMount"><\/div>/, 'nav mount preserved');
});

test('home: still consumes shared state only — no new queries, no food stack', () => {
  for (const dep of ['food-core.js', 'food-display.js', 'nutrition.js']) {
    assert.ok(!HOME.includes(dep), `Home does not load ${dep}`);
  }
  const snapCalls = HOME.match(/buildUserSnapshot\(/g) || [];
  assert.strictEqual(snapCalls.length, 1, 'exactly one snapshot pass');
  const froms = [...new Set(HOME.match(/\.from\('([a-z_]+)'\)/g) || [])];
  assert.deepStrictEqual(froms, [".from('workouts')"],
    'the only direct query is the in-progress workout');
});
