/* benchmarks/set-recovery-browser.js — set-recovery.js over real IndexedDB in a real browser that is KILLED, not
 * closed (roadmap §10.19, Stage 1). Local only: a throwaway server on 127.0.0.1 plays the database; nothing else is
 * contacted. Not part of npm test (needs a browser).      node benchmarks/set-recovery-browser.js */
'use strict';
const http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { chromium } = require('playwright');

const SRC = ['workout-session.js', 'device-store.js', 'set-recovery.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
const rows = { s1: { id: 's1', weight_lbs: 50, reps: null, completed: false }, s2: { id: 's2', weight_lbs: 50, reps: null, completed: false } };
let writes = 0, mode = 'on';      // on · off (no answer, nothing done) · deaf (done, but no answer)
const server = http.createServer((req, res) => {
  if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><script>' + SRC + '</script>'); }
  let text = ''; req.on('data', (d) => { text += d; }); req.on('end', () => {
    const q = JSON.parse(text); if (mode === 'off') return req.socket.destroy();
    let data;
    if (q.read) data = { id: 'x', exercise_id: 'bench', workouts: { id: 'w', user_id: 'a' }, workout_sets: Object.values(rows) };
    else { const hit = Object.values(rows).filter((r) => q.where.every(([k, v]) => r[k] === v)); hit.forEach((r) => { Object.assign(r, q.body); writes++; }); data = hit.map((r) => ({ id: r.id })); }
    if (mode === 'deaf') return req.socket.destroy();
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ data, error: null }));
  });
});
const SETUP = `(() => { const send = (b) => fetch('/', { method: 'POST', body: JSON.stringify(b) }).then((r) => r.json());
  const client = (user) => ({ auth: { getSession: async () => ({ data: { session: { user: { id: user } } } }) }, from: () => { const q = { where: [],
    update(b) { q.body = b; return q; }, eq(k, v) { q.where.push([k, v]); return q; }, is(k) { q.where.push([k, null]); return q; }, select() { return q; },
    maybeSingle: () => send({ read: 1 }), then: (a, b) => send({ body: q.body, where: q.where }).then(a, b) }; return q; } });
  window.phone = (user) => SetRecovery.open(client(user || 'a'), user || 'a');
  window.set = (id) => ({ workoutId: 'w', setId: id, weId: 'x', exercise: 'bench', name: 'Bench', number: 1 });
  window.base = { weight_lbs: 50, reps: null, completed: false }; })()`;

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-recovery-'));
  let ctx, failed = 0;
  const check = (name, ok, detail) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : ' — ' + JSON.stringify(detail))); };
  const launch = async () => { ctx = await chromium.launchPersistentContext(dir, { headless: true, args: ['--mm-profile=' + path.basename(dir)] }); };
  const open = async () => { const p = await ctx.newPage(); await p.goto(url); await p.evaluate(SETUP); return p; };
  const kill = async () => {        // like the phone ending the app or losing power: no unload, no goodbye
    const closed = new Promise((r) => ctx.on('close', r));
    for (const pid of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
      try { if (fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8').includes(path.basename(dir))) process.kill(Number(pid), 'SIGKILL'); } catch (e) { /* already gone */ }
    }
    await closed;
  };
  try {
    await launch(); mode = 'off';
    let p = await open();
    const kept = await p.evaluate(async () => { const q = window.phone(); const a = await q.edit(set('s1'), base, { reps: 8 });
      const b = await q.edit(set('s1'), { ...base, reps: 8 }, { reps: 10, completed: true }); return [a, b]; });
    await kill();
    check('kept before anything is sent', kept.every(Boolean) && writes === 0, { kept, writes });

    await launch(); p = await open();
    const back = await p.evaluate(async () => { const q = window.phone(); await q.load(); await q.sync(); return { s: q.state(), e: q.entries()[0] }; });
    check('killed offline and reopened offline: the latest values are still there, as Pending Sync', back.s.state === 'pending' && back.e.want.reps === 10 && back.e.want.completed === true, back);
    const other = await p.evaluate(async () => { const q = window.phone('b'); await q.load(); return q.entries().length; });
    check('another account on the same phone sees nothing', other === 0, other);

    mode = 'deaf'; await p.evaluate(async () => { const q = window.phone(); await q.sync(); });
    await kill(); mode = 'on';
    await launch(); p = await open();
    const after = await p.evaluate(async () => { const q = window.phone(); const ok = await q.sync(); return { ok, s: q.state() }; });
    check('killed after the server took it but before the answer: recognized, written once', after.ok && after.s.state === 'saved' && writes === 1 && rows.s1.reps === 10, { after, writes, rows });

    mode = 'off'; const two = await open();
    await p.evaluate(() => window.phone().edit(set('s2'), base, { reps: 7 })); await two.evaluate(() => window.phone().edit(set('s2'), base, { reps: 9 }));
    mode = 'on'; const both = await Promise.all([p, two].map((t) => t.evaluate(() => window.phone().sync())));
    const left = await p.evaluate(async () => { const q = window.phone(); await q.load(); return q.entries().length; });
    check('two tabs reconnect together: the last edit is what is saved, nothing is left over', both.every(Boolean) && rows.s2.reps === 9 && left === 0, { both, rows, left });

    const none = await ctx.newPage(); await none.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get() { throw new Error('SecurityError'); } }));
    await none.goto(url); await none.evaluate(SETUP); mode = 'off';
    const no = await none.evaluate(async () => { const q = window.phone(); const k = await q.edit(set('s1'), { weight_lbs: 50, reps: 10, completed: true }, { reps: 11 }); await q.sync(); return { k, s: q.state() }; });
    check('storage switched off: never "kept", Save Failed', no.k === false && no.s.state === 'failed' && no.s.unkept === 1, no);
    mode = 'on'; check('storage switched off: still saved once connected', await none.evaluate(async () => { const q = window.phone(); await q.edit(set('s1'), { weight_lbs: 50, reps: 10, completed: true }, { reps: 11 }); return q.sync(); }) && rows.s1.reps === 11, rows);
  } finally { await ctx.close().catch(() => {}); server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
})();
