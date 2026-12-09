// Release gate for rollout step R3 (enforcement): every client write to food_logs/foods must be
// reachable only through nuSaveLog's legacy branch, which the write-boundary flag bypasses.
// If a new direct write appears, this fails until it is routed through the boundary.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const files = fs.readdirSync(__dirname).filter((f) => /\.(js|html)$/.test(f) && !/\.test\.js$/.test(f));

function fnBody(src, name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' exists');
  let depth = 0, i = src.indexOf('{', start);
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(start, j + 1);
  }
  throw new Error('unbalanced ' + name);
}

test('direct food_logs/foods writes exist only in nuSaveLog (legacy branch) and nuUpsertFood', () => {
  const sites = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8');
    const re = /from\('(food_logs|foods)'\)([\s\S]{0,200})/g;
    let m;
    while ((m = re.exec(src))) {
      const tail = m[2].split(/from\(/)[0];
      if (/\.(insert|update|upsert)\(/.test(tail)) sites.push(f + ':' + src.slice(0, m.index).split('\n').length);
    }
  }
  const nutrition = fs.readFileSync(path.join(__dirname, 'nutrition.js'), 'utf8');
  const allowed = [fnBody(nutrition, 'nuSaveLog'), fnBody(nutrition, 'nuUpsertFood')];
  for (const site of sites) {
    const [file, line] = site.split(':');
    assert.strictEqual(file, 'nutrition.js', 'direct write outside nutrition.js: ' + site);
    const before = nutrition.split('\n').slice(0, +line).join('\n').length;
    const inside = allowed.some((body) => { const at = nutrition.indexOf(body); return before >= at && before <= at + body.length; });
    assert.ok(inside, 'direct write outside the legacy save path: ' + site);
  }
  assert.ok(sites.length >= 1);
});

test('the boundary check is the first thing nuSaveLog does; nuUpsertFood is only reached from nuSaveLog', () => {
  const nutrition = fs.readFileSync(path.join(__dirname, 'nutrition.js'), 'utf8');
  const body = fnBody(nutrition, 'nuSaveLog');
  const firstStatement = body.slice(body.indexOf('{') + 1).trim().split('\n')[0];
  assert.match(firstStatement, /window\.NU_WRITE_BOUNDARY === true/);
  for (const f of files) {
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8');
    const calls = (src.match(/nuUpsertFood\(/g) || []).length - (src.includes('function nuUpsertFood(') ? 1 : 0);
    if (f !== 'nutrition.js') assert.strictEqual(calls, 0, 'nuUpsertFood called from ' + f);
  }
  const outside = nutrition.replace(body, '').replace(fnBody(nutrition, 'nuUpsertFood'), '');
  assert.strictEqual((outside.match(/nuUpsertFood\(/g) || []).length, 0, 'nuUpsertFood called outside nuSaveLog');
});
