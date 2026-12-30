/* ──────────────────────────────────────────────────────────────────────────
 * Where a named migration lives: supabase/pending/<name>.sql while it waits,
 * supabase/migrations/<version>_<name>.sql once it has been applied. Tests
 * that read its SQL use this, so promoting the file does not break them, and a
 * missing or doubled file is an error, never a skipped check.
 * ──────────────────────────────────────────────────────────────────────── */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function migrationFile(name, root = path.join(__dirname, '..', 'supabase')) {
  const found = [
    ...fs.readdirSync(path.join(root, 'pending')).filter((f) => f === name + '.sql').map((f) => path.join(root, 'pending', f)),
    ...fs.readdirSync(path.join(root, 'migrations')).filter((f) => /^\d{14}_/.test(f) && f.slice(15) === name + '.sql').map((f) => path.join(root, 'migrations', f)),
  ];
  if (found.length !== 1) throw new Error(`migration ${name}: expected exactly one file, pending or applied, found ${found.length}`);
  return found[0];
}

module.exports = { migrationFile, migrationSql: (name, root) => fs.readFileSync(migrationFile(name, root), 'utf8') };
