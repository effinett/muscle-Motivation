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

    /* Writing. A write goes through only if what it replaces is still what the
     * person was shown: the old value travels along as a filter, so the database
     * compares and writes in one step. Otherwise nothing is written and the error
     * says `changed`; the page then loads the new numbers and asks again. */
    function refused(says, changed) { var e = new Error(says); e.says = says; e.changed = !!changed; return e; }
    function table() { return client.from('measurement_logs'); }
    // A number is the same within a millionth of an inch, whatever digits were stored.
    function holds(query, column, value) {
      return value == null ? query.is(column, null) : query.gte(column, value - 1e-6).lte(column, +value + 1e-6);
    }
    function holdsNote(query, note) { return note == null ? query.is('note', null) : query.eq('note', note); }
    function same(a, b) { return a == null || b == null ? a == null && b == null : Math.abs(a - b) <= 1e-6; }
    // The database refuses an entry without a number: the rest was removed meanwhile.
    function emptied(error) { return !!error && error.code === '23514' && /has_value_check|any_site_check/.test(error.message); }

    /* patch: only the columns that changed; null clears one. `row` is the entry
     * as the form showed it. Naming only those columns keeps everything else that
     * day, including values another device saved. */
    async function saveLog(date, patch, note, row) {
      var res, is;
      // Onto the entry `where` finds, if the columns named still hold what `seen` says.
      async function put(where, seen) {
        var keys = Object.keys(patch), body = Object.assign({ updated_at: new Date().toISOString() }, patch), noted = note !== undefined;
        if (noted) body.note = note || null;
        var query = where(table().update(body));
        keys.forEach(function (c) { query = holds(query, c, seen[c]); });
        if (noted) query = holdsNote(query, seen.note);
        res = await query.select('id');
        if (res.error && !emptied(res.error)) throw res.error;
        if (!res.error && (res.data || []).length) return 'saved';
        res = await where(table().select(['id'].concat(keys, 'note').join(', ')));
        if (res.error) throw res.error;
        var now = (res.data || [])[0];
        if (!now) return 'missing';
        // Already as asked: an earlier try arrived, only its answer was lost.
        return keys.every(function (c) { return same(now[c], patch[c]); }) && (!noted || (now.note || null) === body.note) ? 'saved' : 'changed';
      }
      function check(is) { if (is === 'changed') throw refused('This day changed since you opened it, so nothing was saved.', true); return is; }

      if (row && check(await put(function (q) { return q.eq('id', row.id).eq('user_id', userId); }, row)) === 'saved') return;
      // A new day, or one that was deleted elsewhere: save what was typed.
      var typed = {};
      Object.keys(patch).forEach(function (c) { if (patch[c] != null) typed[c] = patch[c]; });
      if (!Object.keys(typed).length) throw refused('This entry was deleted on another device, so there is nothing left to change.');
      patch = typed;
      note = note || undefined;
      res = await table().upsert(Object.assign({ user_id: userId, logged_on: date, updated_at: new Date().toISOString() }, typed, note ? { note: note } : null),
        { onConflict: 'user_id,logged_on', ignoreDuplicates: true }).select('id');
      if (res.error) throw res.error;
      if ((res.data || []).length) return;
      // Another device made that day's entry meanwhile: add to it, replace nothing.
      is = check(await put(function (q) { return q.eq('logged_on', date).eq('user_id', userId); }, {}));
      if (is === 'missing') throw new Error('entry came and went');
    }

    // Asked at the moment of deleting, not when the page loaded: the database may have changed since.
    async function hasNewColumns(id) {
      var res = await table().select(M.ADDED_COLUMNS.join(', ')).eq('id', id).eq('user_id', userId);
      if (res.error && !missingColumn(res.error)) throw res.error;
      return !res.error;
    }

    /* Delete an entry if it still is what `row` says. Answers 'deleted',
     * 'changed' (nothing was touched) or 'missing'. With the newer columns this is
     * one database function. A plain delete would then remove only part of the
     * day, so it is never the way out: it is sent only to a database that does not
     * have those columns. */
    async function removeLog(row) {
      var res;
      if (await hasNewColumns(row.id)) {
        var seen = { note: row.note == null ? null : row.note };
        M.COLUMNS.forEach(function (c) { if (c in row) seen[c] = row[c]; });
        res = await client.rpc('delete_measurement_log', { p_id: row.id, p_seen: seen });
        if (res.error && res.error.code === 'PGRST202') throw refused('Deleting isn’t available right now. Nothing was changed. Try again in a minute.');
        if (res.error) throw res.error;
        return res.data;
      }
      res = table().delete().eq('id', row.id).eq('user_id', userId);
      M.BASE_COLUMNS.forEach(function (c) { res = holds(res, c, row[c]); });
      res = await holdsNote(res, row.note).select('id');
      if (res.error) throw res.error;
      if ((res.data || []).length) return 'deleted';
      res = await table().select(['id'].concat(M.BASE_COLUMNS).join(', ')).eq('id', row.id).eq('user_id', userId);
      if (res.error) throw res.error;
      if (!(res.data || []).length) return 'missing';
      // An entry without any older number exists only with the newer columns: they arrived in between, and the
      // database kept just what those hold.
      if (!M.BASE_COLUMNS.some(function (c) { return res.data[0][c] != null; })) {
        throw refused('The older numbers from this day are gone. Newer ones from another device were kept. Check them, then confirm again.', true);
      }
      return 'changed';
    }

    /* One measurement out of a day's entry, if it still is the one shown. The
     * entry goes when it holds nothing else, note included. Another device added
     * something meanwhile: that stays, and only this one is cleared. */
    async function clearColumn(row, column) {
      var after = Object.assign({}, row), res;
      after[column] = null;
      if (!M.hasValue(after) && await removeLog(row) !== 'changed') return;
      res = await holds(table().update({ [column]: null, updated_at: new Date().toISOString() }).eq('id', row.id).eq('user_id', userId), column, row[column]).select('id');
      if (res.error && !emptied(res.error)) throw res.error;
      if (!res.error && (res.data || []).length) return;
      res = await table().select('id, ' + column).eq('id', row.id).eq('user_id', userId);
      if (res.error) throw res.error;
      if (!(res.data || []).length || res.data[0][column] == null) return;                    // gone already
      throw refused('This entry changed since you opened it, so nothing was deleted. Check it, then confirm again.', true);
    }

    // row: the entry as the person was shown it. Already gone is fine; different is not.
    async function deleteLog(row) {
      var is = await removeLog(row);
      if (is !== 'deleted' && is !== 'missing') throw refused('This day changed since you opened it, so nothing was deleted. Check it, then confirm again.', true);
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
          return client.from('exercises').select('id, name, primary_muscle, secondary_muscles, movement_pattern, tracking_type, is_assisted, aliases, equipment', count ? { count: 'exact' } : undefined).order('id');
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
