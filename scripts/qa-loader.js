#!/usr/bin/env node
/* scripts/qa-loader.js — loads scripts/qa-seed.js into the QA project byte for byte, without a database password.
 *
 *   node scripts/qa-loader.js sql                     prints the temporary loader function (apply to the QA project only)
 *   node scripts/qa-loader.js load <ref> <public key>  sends the seed files, in order, through it
 *
 * The loader runs nothing but the exact files whose SHA-256 is written into it, once each and in order, and it
 * removes itself after the last one of its set. It holds no secret and accepts no other SQL. */
'use strict';
const crypto = require('node:crypto');
const { files } = require('./qa-seed.js');
const AC = require('../app-config.js');
const LOAD = ['01-structure.sql', '02-catalog.sql', '03-gym-lengths.sql', '04-other-lengths.sql'];   // 05 needs the accounts first
const body = (name) => files()[name];
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');

function loaderSql() {
  return `CREATE FUNCTION public.qa_seed_load(part text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO public, pg_temp SET statement_timeout TO '120s' AS $loader$
DECLARE
  k_parts constant text[] := ARRAY[${LOAD.map((f) => "'" + sha(body(f)) + "'").join(', ')}];
  v_step int := array_position(k_parts, encode(sha256(convert_to(part, 'UTF8')), 'hex'));
  v_done int := coalesce(nullif(obj_description('public.qa_seed_load(text)'::regprocedure), ''), '0')::int;
BEGIN
  IF v_step IS NULL THEN RAISE EXCEPTION 'qa_seed_load: not one of the reviewed files'; END IF;
  IF v_step <> v_done + 1 THEN RAISE EXCEPTION 'qa_seed_load: step % is not next', v_step; END IF;
  EXECUTE part;
  IF v_step = array_length(k_parts, 1) THEN DROP FUNCTION public.qa_seed_load(text);
  ELSE EXECUTE format('COMMENT ON FUNCTION public.qa_seed_load(text) IS %L', v_step); END IF;
  RETURN 'step ' || v_step || ' of ' || array_length(k_parts, 1) || ' done';
END $loader$;
REVOKE ALL ON FUNCTION public.qa_seed_load(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.qa_seed_load(text) TO anon;
`;
}
async function load(ref, key) {
  if (!/^[a-z0-9]{20}$/.test(ref || '') || ref === AC.PRODUCTION_REF || !key || key === AC.PRODUCTION.supabaseAnonKey) {
    console.error('Give the QA project ref and its public key. Production is refused.'); return 2;
  }
  for (const f of LOAD) {
    const r = await fetch('https://' + ref + '.supabase.co/rest/v1/rpc/qa_seed_load', { method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ part: body(f) }) });
    console.log(f, r.status, (await r.text()).slice(0, 400));
    if (!r.ok) return 1;
  }
  return 0;
}
if (require.main === module) {
  const [cmd, ref, key] = process.argv.slice(2);
  if (cmd === 'sql') process.stdout.write(loaderSql());
  else if (cmd === 'load') load(ref, key).then((c) => { process.exitCode = c; });
  else { console.error('usage: qa-loader.js sql | load <ref> <public key>'); process.exitCode = 2; }
}
module.exports = { LOAD, body, sha, loaderSql };
