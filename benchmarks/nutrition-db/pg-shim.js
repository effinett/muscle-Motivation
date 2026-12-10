// A small, test-only stand-in for the supabase-js query builder that executes
// each call as real SQL against an isolated PostgreSQL, the way PostgREST does:
// connect as a non-superuser `authenticator`, SET LOCAL ROLE to `authenticated`
// or `anon`, and expose the caller's identity through request.jwt.claims so
// RLS policies (auth.uid() = user_id) are enforced by the database itself.
//
// Supports exactly the builder calls nutrition.js makes: select, eq, neq, in,
// order, limit, single, maybeSingle, insert, update, upsert(onConflict), delete.
// Any other method throws, so an unmodelled call can never pass silently.
// It is NOT PostgREST: no HTTP layer, JWT verification, schema cache, Prefer
// headers or error-code translation beyond the documented PGRST116 cases.
'use strict';
const { spawnSync } = require('node:child_process');

function q(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
function ident(s) {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('unsafe identifier: ' + s);
  return s;
}
function cols(list) {
  if (!list || list === '*') return '*';
  return list.split(',').map(function (c) { return ident(c.trim()); }).join(', ');
}

function createShim(opts) {
  const conn = opts.conn;              // { host, port, db, user }
  const log = opts.log || function () {};
  let identity = { role: 'anon', sub: null };

  function run(sql) {
    const claims = identity.sub ? { sub: identity.sub, role: identity.role } : { role: identity.role };
    const script = [
      'BEGIN;',
      'SET LOCAL ROLE ' + ident(identity.role) + ';',
      'SET LOCAL "request.jwt.claims" = ' + q(JSON.stringify(claims)) + ';',
      sql + ';',
      'COMMIT;',
    ].join('\n');
    const r = spawnSync('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose',
      '-h', conn.host, '-p', String(conn.port), '-U', conn.user, '-d', conn.db, '-f', '-'],
      { input: script, encoding: 'utf8', env: { PATH: process.env.PATH } });
    const err = (r.stderr || '').match(/ERROR:\s+([0-9A-Z]{5}):\s+([^\n]*)/);
    const entry = { role: identity.role, sub: identity.sub, sql: sql, ok: r.status === 0 && !err };
    if (!entry.ok) {
      entry.error = err ? { code: err[1], message: err[2] } : { code: 'SHIM', message: (r.stderr || 'psql failed').trim() };
      log(entry);
      return { data: null, error: entry.error };
    }
    const out = (r.stdout || '').trim();
    entry.rows = out ? JSON.parse(out).length : 0;
    log(entry);
    return { data: out ? JSON.parse(out) : [], error: null };
  }

  function builder(table) {
    const st = { table: ident(table), op: null, sel: null, where: [], order: [], limit: null, card: null, payload: null, conflict: null };
    const b = {};
    b.select = function (c) { if (!st.op) st.op = 'select'; st.sel = c || '*'; return b; };
    b.insert = function (p) { st.op = 'insert'; st.payload = p; return b; };
    b.update = function (p) { st.op = 'update'; st.payload = p; return b; };
    b.upsert = function (p, o) { st.op = 'upsert'; st.payload = p; st.conflict = o && o.onConflict; return b; };
    b.delete = function () { st.op = 'delete'; return b; };
    // Each filter renders with an optional table prefix (UPDATE ... FROM needs it).
    b.eq = function (c, v) { ident(c); st.where.push(function (p) { return p + c + ' = ' + q(v); }); return b; };
    b.neq = function (c, v) { ident(c); st.where.push(function (p) { return p + c + ' <> ' + q(v); }); return b; };
    b.in = function (c, vs) { ident(c); st.where.push(function (p) { return vs.length ? p + c + ' IN (' + vs.map(q).join(', ') + ')' : 'false'; }); return b; };
    b.order = function (c, o) { st.order.push(ident(c) + (o && o.ascending === false ? ' DESC' : ' ASC')); return b; };
    b.limit = function (n) { st.limit = Math.max(0, n | 0); return b; };
    b.single = function () { st.card = 'single'; return b; };
    b.maybeSingle = function () { st.card = 'maybe'; return b; };
    b.then = function (res, rej) {
      try { return Promise.resolve(exec(st)).then(res, rej); } catch (e) { return Promise.reject(e).then(res, rej); }
    };
    return new Proxy(b, { get: function (t, k) {
      if (k in t) return t[k];
      if (typeof k === 'symbol') return undefined;
      throw new Error('pg-shim: unsupported builder method .' + String(k) + '()');
    } });
  }

  function exec(st) {
    const T = 'public.' + st.table;
    function where(prefix) {
      return st.where.length ? ' WHERE ' + st.where.map(function (f) { return f(prefix); }).join(' AND ') : '';
    }
    const W = where('');
    const ret = st.sel ? cols(st.sel) : null;
    let sql;
    if (st.op === 'select') {
      sql = 'SELECT coalesce(json_agg(t), \'[]\'::json) FROM (SELECT ' + cols(st.sel) + ' FROM ' + T + W +
        (st.order.length ? ' ORDER BY ' + st.order.join(', ') : '') + (st.limit != null ? ' LIMIT ' + st.limit : '') + ') t';
    } else if (st.op === 'insert' || st.op === 'upsert') {
      const rows = Array.isArray(st.payload) ? st.payload : [st.payload];
      const keys = Object.keys(rows[0]).map(ident);
      let ins = 'INSERT INTO ' + T + ' (' + keys.join(', ') + ') SELECT ' + keys.join(', ') +
        ' FROM json_populate_recordset(NULL::' + T + ', ' + q(JSON.stringify(rows)) + '::json)';
      if (st.op === 'upsert') {
        const target = st.conflict.split(',').map(function (c) { return ident(c.trim()); });
        const set = keys.filter(function (k) { return target.indexOf(k) < 0; })
          .map(function (k) { return k + ' = EXCLUDED.' + k; });
        ins += ' ON CONFLICT (' + target.join(', ') + ') ' + (set.length ? 'DO UPDATE SET ' + set.join(', ') : 'DO NOTHING');
      }
      sql = 'WITH t AS (' + ins + ' RETURNING ' + (ret || 'NULL AS x') + ') SELECT coalesce(json_agg(t), \'[]\'::json) FROM t';
    } else if (st.op === 'update') {
      const keys = Object.keys(st.payload).map(ident);
      sql = 'WITH t AS (UPDATE ' + T + ' SET ' + keys.map(function (k) { return k + ' = j.' + k; }).join(', ') +
        ' FROM json_populate_record(NULL::' + T + ', ' + q(JSON.stringify(st.payload)) + '::json) j' +
        where(T + '.') + ' RETURNING ' + (ret ? ret.split(', ').map(function (c) { return c === '*' ? T + '.*' : T + '.' + c; }).join(', ') : 'NULL AS x') +
        ') SELECT coalesce(json_agg(t), \'[]\'::json) FROM t';
    } else if (st.op === 'delete') {
      sql = 'WITH t AS (DELETE FROM ' + T + W + ' RETURNING ' + (ret || 'NULL AS x') + ') SELECT coalesce(json_agg(t), \'[]\'::json) FROM t';
    } else throw new Error('pg-shim: no operation');

    const r = run(sql);
    if (r.error) return r;
    let data = r.data;
    const count = data.length;
    if (st.op !== 'select' && !st.sel) data = null;   // PostgREST "return=minimal"
    if (st.card === 'single') {
      if (count !== 1) return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, ' + count + ' rows returned' }, count: count };
      data = data ? data[0] : null;
    } else if (st.card === 'maybe') {
      if (count > 1) return { data: null, error: { code: 'PGRST116', message: 'multiple rows returned' }, count: count };
      data = data && data.length ? data[0] : null;
    }
    return { data: data, error: null, count: count };
  }

  return {
    as: function (role, sub) { identity = { role: role, sub: sub || null }; },
    identity: function () { return identity; },
    raw: run,                                   // run SQL under the current identity
    client: {
      from: builder,
      auth: { getSession: async function () {
        return { data: { session: identity.sub ? { access_token: 'synthetic', user: { id: identity.sub } } : null } };
      } },
    },
  };
}

module.exports = { createShim };
