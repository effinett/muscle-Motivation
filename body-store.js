/* ──────────────────────────────────────────────────────────────────────────
 * Body store: everything the Progress body map reads and writes.
 *
 *   var store = BodyStore.create(supabaseClient, userId);
 *
 * The page logic (body-progress.js) knows only these functions, so the preview
 * in docs/prototypes can run the same page on invented data.
 *
 * Every read asks for the newest columns and, if the database does not have
 * them yet, reads the older ones instead and says so (`extended: false`). A
 * failed or incomplete read throws: a partial log would show false numbers.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var M = node ? require('./body-measures.js') : global.BodyMeasures;
  var G = node ? require('./muscle-groups.js') : global.MuscleGroups, missingColumn = G.missingColumn;

  var PAGE = 500, WORKOUT_PAGE = 200, AT_ONCE = 4;

  function create(client, userId) {
    /* Every row of a query, however many the server allows per request. The
     * first page carries the total; the rest are asked for a few at a time. */
    async function all(build, size) {
      var first = await build(true).range(0, size - 1);
      if (first.error) throw first.error;
      var rows = first.data || [], total = first.count == null ? rows.length : first.count, step = rows.length;
      if (step && total > step) {
        var starts = [];
        for (var o = step; o < total; o += step) starts.push(o);
        for (var i = 0; i < starts.length; i += AT_ONCE) {
          var batch = await Promise.all(starts.slice(i, i + AT_ONCE).map(function (s) { return build(false).range(s, s + step - 1); }));
          batch.forEach(function (r) { if (r.error) throw r.error; rows = rows.concat(r.data || []); });
        }
      }
      var seen = {};
      rows = rows.filter(function (r) { return seen[r.id] ? false : (seen[r.id] = true); });
      if (rows.length < total) throw new Error('incomplete read: ' + rows.length + ' of ' + total);
      return rows;
    }

    function logs(columns) {
      return all(function (count) {
        return client.from('measurement_logs').select(['id', 'logged_on'].concat(columns, 'note').join(', '), count ? { count: 'exact' } : undefined)
          .eq('user_id', userId).order('logged_on', { ascending: false }).order('id');
      }, PAGE);
    }

    async function loadLogs() {
      try { return { rows: await logs(M.COLUMNS), extended: true }; }
      catch (e) { if (!missingColumn(e)) throw e; }
      return { rows: await logs(M.BASE_COLUMNS), extended: false };
    }

    /* patch: only the columns that changed; null clears one. `row` is the entry
     * being edited. Naming only those columns keeps everything else that day,
     * including values another device saved. */
    async function saveLog(date, patch, note, row) {
      var body = Object.assign({ updated_at: new Date().toISOString() }, patch);
      if (note !== undefined) body.note = note || null;
      var table = client.from('measurement_logs'), res;
      if (row) {
        res = await table.update(body).eq('id', row.id).eq('user_id', userId).select('id');
        if (res.error) throw res.error;
        if (res.data && res.data.length) return;                  // else: deleted elsewhere, so save it as new
      }
      Object.keys(patch).forEach(function (c) { if (patch[c] == null) delete body[c]; });
      if (!Object.keys(patch).some(function (c) { return patch[c] != null; })) {
        var gone = new Error('entry not found');
        gone.says = 'This entry was deleted on another device, so there is nothing left to change.';
        throw gone;
      }
      res = await client.from('measurement_logs').upsert(Object.assign({ user_id: userId, logged_on: date }, body), { onConflict: 'user_id,logged_on' }).select('id');
      if (res.error) throw res.error;
    }

    /* Delete a whole entry, or with `only` just when that is its last value.
     * Once the newer columns exist the database keeps them from a plain delete,
     * because an older app version would remove values it never showed. This app
     * shows all of them, so it asks for the real thing. Says whether it went. */
    async function removeLog(id, only, extended) {
      var res;
      if (extended) {
        res = await client.rpc('delete_measurement_log', { p_id: id, p_only: only || null });
        if (!res.error) return res.data === true;
        if (res.error.code !== 'PGRST202') throw res.error;         // taken back, or not listed yet
      }
      res = client.from('measurement_logs').delete().eq('id', id).eq('user_id', userId);
      if (only) M.BASE_COLUMNS.forEach(function (c) { if (c !== only) res = res.is(c, null); });
      res = await res.select('id');
      if (res.error) throw res.error;
      return (res.data || []).length > 0;
    }

    // One measurement out of a day's entry. The entry goes only when nothing is
    // left in it, and the database check has the last word on that.
    async function clearColumn(row, column, extended) {
      var after = Object.assign({}, row), res;
      after[column] = null;
      // Not deleted: another device added a value meanwhile. Keep that, clear only ours.
      if (!M.hasValue(after) && await removeLog(row.id, column, extended)) return;
      res = await client.from('measurement_logs').update({ [column]: null, updated_at: new Date().toISOString() }).eq('id', row.id).eq('user_id', userId);
      if (res.error) throw res.error;
    }

    async function deleteLog(id, extended) {
      if (await removeLog(id, null, extended)) return;
      var res = await client.from('measurement_logs').select('id').eq('id', id).eq('user_id', userId);
      if (res.error) throw res.error;
      if (!(res.data || []).length) return;                          // another device deleted it first
      var kept = new Error('entry kept');
      kept.says = 'This day also has newer measurements this page did not show, so they were kept. Reload the page to see them.';
      throw kept;
    }

    function customs(extra) {
      return all(function (count) {
        return client.from('user_exercises').select('id, name, archived_at' + extra, count ? { count: 'exact' } : undefined).eq('user_id', userId).order('id');
      }, PAGE);
    }

    async function loadTraining() {
      var results = await Promise.all([
        all(function (count) {
          return client.from('workouts')
            .select('id, name, date, completed, workout_exercises(id, exercise_name, exercise_id, user_exercise_id, workout_sets(weight_lbs, reps, completed, is_warmup))', count ? { count: 'exact' } : undefined)
            .eq('user_id', userId).eq('completed', true).order('date', { ascending: false }).order('id');
        }, WORKOUT_PAGE),
        all(function (count) {
          return client.from('exercises').select('id, name, primary_muscle, secondary_muscles, movement_pattern, tracking_type, is_assisted', count ? { count: 'exact' } : undefined).order('id');
        }, PAGE),
        customs(', ' + G.CUSTOM_COLUMNS).then(function (rows) { return { rows: rows, extended: true }; }, function (e) {
          if (!missingColumn(e)) throw e;
          return customs('').then(function (rows) { return { rows: rows, extended: false }; });
        }),
      ]);
      return { workouts: results[0], catalog: results[1], customs: results[2].rows, canClassify: results[2].extended };
    }

    // fields: MuscleGroups.clean output.
    async function saveMuscles(id, fields) {
      var res = await client.from('user_exercises').update(Object.assign({ updated_at: new Date().toISOString() }, fields))
        .eq('id', id).eq('user_id', userId).select('id');
      if (res.error) throw res.error;
      if (!(res.data || []).length) throw new Error('exercise not found');
    }

    return { loadLogs: loadLogs, saveLog: saveLog, clearColumn: clearColumn, deleteLog: deleteLog, loadTraining: loadTraining, saveMuscles: saveMuscles };
  }

  var api = { create: create };
  if (node) module.exports = api;
  else global.BodyStore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
