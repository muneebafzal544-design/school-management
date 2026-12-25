const { todayPK } = require('../utils/pkTime');
const pool = require('../db');
const { serverErr } = require('../utils/serverErr');
const { logAction } = require('../middleware/auditLog');

// The backup covers EVERY table of the school's schema (read from the database,
// so new modules are included automatically). Only these are left out:
//  - EPHEMERAL: sessions/tokens/attempt counters — useless after a restore (and
//    they are cleared on restore so every user simply logs in again)
//  - PLATFORM: super-admin tables that live next to a legacy school in `public`
const EPHEMERAL = new Set(['_migrations', 'schema_migrations', 'refresh_tokens', 'password_reset_tokens', 'login_attempts', 'push_tokens']);
const PLATFORM = new Set(['schools', 'school_subscriptions', 'subscription_plans', 'subscription_payments', 'school_activity',
  'super_admins', 'super_admin_login_attempts', 'blocked_ips']);
// Credentials are never written to a backup file
const SECRET_COLUMNS = { users: ['password'], webhook_endpoints: ['secret'] };
const LOCKED_PASSWORD = '$2b$10$lockedaccountplaceholderXXXXXXXXXXXXXXXXXXXXXX';
const CHUNK = 500;
const TIME_TYPES = new Set(['date', 'timestamp without time zone', 'timestamp with time zone', 'time without time zone', 'time with time zone', 'interval']);

const q = (id) => '"' + String(id).replace(/"/g, '""') + '"';
const currentSchema = () => pool.schemaStore.getStore() || 'public';

async function listTables(client, schema) {
  const { rows } = await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = $1 AND table_type = 'BASE TABLE' ORDER BY table_name`, [schema]);
  const all = rows.map((r) => r.table_name);
  const backedUp = all.filter((t) => !EPHEMERAL.has(t) && !(schema === 'public' && PLATFORM.has(t)));
  const ephemeral = all.filter((t) => EPHEMERAL.has(t) && t !== '_migrations' && t !== 'schema_migrations');
  return { all, backedUp, ephemeral };
}

// Parents before children, from the real foreign keys (self references ignored).
async function dependencyOrder(client, schema, tables) {
  const { rows } = await client.query(
    `SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent, cl.relname AS child_name, pl.relname AS parent_name
       FROM pg_constraint c
       JOIN pg_class cl ON cl.oid = c.conrelid JOIN pg_namespace n ON n.oid = cl.relnamespace
       JOIN pg_class pl ON pl.oid = c.confrelid
      WHERE c.contype = 'f' AND n.nspname = $1`, [schema]);
  const set = new Set(tables);
  const deps = new Map(tables.map((t) => [t, new Set()]));
  for (const r of rows) {
    if (r.child_name !== r.parent_name && set.has(r.child_name) && set.has(r.parent_name)) deps.get(r.child_name).add(r.parent_name);
  }
  const out = []; const done = new Set();
  while (out.length < tables.length) {
    const ready = tables.filter((t) => !done.has(t) && [...deps.get(t)].every((d) => done.has(d)));
    if (!ready.length) {
      // FK cycle: take the table that waits for the fewest unfinished parents
      const rest = tables.filter((t) => !done.has(t));
      rest.sort((a, b) => [...deps.get(a)].filter((d) => !done.has(d)).length - [...deps.get(b)].filter((d) => !done.has(d)).length);
      out.push(rest[0]); done.add(rest[0]); continue;
    }
    for (const t of ready) { out.push(t); done.add(t); }
  }
  return out;
}

/* ─── GET /api/backup/export ─────────────────────────────────────────── */
const exportBackup = async (req, res) => {
  const client = await pool.connect();
  try {
    const schema = currentSchema();
    // One snapshot for all tables, so the backup is consistent while people keep working
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const { backedUp } = await listTables(client, schema);

    const backup = {
      app:         'SchoolMS',
      version:     '2.0',
      schema,
      exported_at: new Date().toISOString(),
      exported_by: req.user?.name ?? 'admin',
      tables:      {},
    };
    for (const table of backedUp) {
      // Dates/times leave as exact text: letting the driver turn them into JS Dates
      // (and JSON into UTC ISO strings) shifted every date by a day on restore.
      const { rows: cols } = await client.query(
        `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position`, [schema, table]);
      const sel = cols.map((c) => (TIME_TYPES.has(c.data_type) ? `${q(c.column_name)}::text AS ${q(c.column_name)}` : q(c.column_name))).join(', ');
      const { rows } = await client.query(`SELECT ${sel} FROM ${q(schema)}.${q(table)}`);
      const secret = SECRET_COLUMNS[table];
      backup.tables[table] = secret ? rows.map((r) => { const c = { ...r }; secret.forEach((k) => delete c[k]); return c; }) : rows;
    }
    await client.query('COMMIT');

    const totalRows = Object.values(backup.tables).reduce((sum, rows) => sum + rows.length, 0);
    backup.total_rows = totalRows;

    await logAction({
      userId:     req.user?.id,
      username:   req.user?.name ?? 'admin',
      action:     'backup_export',
      resource:   'backup',
      resourceId: null,
      details:    { total_rows: totalRows, tables: backedUp.length },
      req,
    }).catch(() => {});

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="schoolms-backup-${todayPK()}.json"`);
    return res.json(backup);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    serverErr(res, err);
  } finally { client.release(); }
};

/* ─── POST /api/backup/restore ──────────────────────────────────────────
   Body: { confirm: "RESTORE", tables: { tableName: [...rows] } }
   Admin only. Replaces the school's data with the backup, all-or-nothing.
   Passwords are not in backups: existing users keep their current password,
   users that did not exist before get a locked one and must reset it.
   ─────────────────────────────────────────────────────────────────────── */
const restoreBackup = async (req, res) => {
  const { confirm, tables } = req.body;

  if (confirm !== 'RESTORE') {
    return res.status(400).json({
      success: false,
      message: 'Send { confirm: "RESTORE" } to confirm this destructive action.',
    });
  }
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    return res.status(400).json({ success: false, message: 'Invalid backup data.' });
  }

  const client = await pool.connect();
  try {
    const schema = currentSchema();
    await client.query('BEGIN');
    const { backedUp, ephemeral } = await listTables(client, schema);

    // Only tables that really exist here are restored (names never reach SQL otherwise)
    const unknown = Object.keys(tables).filter((t) => !backedUp.includes(t));
    const restorable = backedUp.filter((t) => Array.isArray(tables[t]));
    if (!restorable.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'The backup contains no tables for this school.' });
    }
    // A table missing from the file would silently be wiped by the restore of its parents,
    // so a file that skips tables which currently hold data is refused.
    const missingWithData = [];
    for (const t of backedUp.filter((t) => !restorable.includes(t))) {
      const { rows: [c] } = await client.query(`SELECT EXISTS (SELECT 1 FROM ${q(schema)}.${q(t)}) AS has`);
      if (c.has) missingWithData.push(t);
    }
    if (missingWithData.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `This backup is missing tables that currently hold data: ${missingWithData.join(', ')}. Restore was cancelled, nothing changed.`,
      });
    }

    // Keep current passwords
    const oldPasswords = new Map();
    if (restorable.includes('users')) {
      const { rows } = await client.query(`SELECT id, username, password FROM ${q(schema)}.users`);
      rows.forEach((u) => { oldPasswords.set('u:' + u.username, u.password); oldPasswords.set('i:' + u.id, u.password); });
    }

    // Empty everything in one statement (no CASCADE: an unexpected dependent table aborts the restore)
    const toTruncate = [...restorable, ...ephemeral].map((t) => `${q(schema)}.${q(t)}`).join(', ');
    await client.query(`TRUNCATE TABLE ${toTruncate} RESTART IDENTITY`);

    // Triggers (e.g. "create a chat room for every new class") must not run: the backup
    // already contains what they would create. They are switched back on before COMMIT.
    for (const t of restorable) await client.query(`ALTER TABLE ${q(schema)}.${q(t)} DISABLE TRIGGER USER`);

    const ordered = await dependencyOrder(client, schema, restorable);
    let totalInserted = 0;
    for (const table of ordered) {
      const rows = tables[table];
      if (!rows.length) continue;

      const { rows: colRows } = await client.query(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema=$1 AND table_name=$2
            AND is_generated = 'NEVER' AND COALESCE(identity_generation, '') <> 'ALWAYS'`, [schema, table]);
      const valid = new Set(colRows.map((c) => c.column_name));
      const cols = [...new Set(rows.flatMap((r) => Object.keys(r || {})))].filter((c) => valid.has(c));
      if (!cols.length) continue;
      const colList = cols.map(q).join(', ');

      for (let i = 0; i < rows.length; i += CHUNK) {
        let chunk = rows.slice(i, i + CHUNK);
        if (table === 'users') {
          chunk = chunk.map((r) => {
            const pw = r.password || oldPasswords.get('u:' + r.username) || oldPasswords.get('i:' + r.id);
            return pw ? { ...r, password: pw } : { ...r, password: LOCKED_PASSWORD, must_change_password: true };
          });
        }
        const useCols = table === 'users' && !cols.includes('password') ? [...cols, 'password'] : cols;
        const useList = useCols.map(q).join(', ');
        await client.query(
          `INSERT INTO ${q(schema)}.${q(table)} (${useList})
           SELECT ${useList} FROM jsonb_populate_recordset(NULL::${q(schema)}.${q(table)}, $1::jsonb)`,
          [JSON.stringify(chunk)]
        );
        totalInserted += chunk.length;
      }

      if (valid.has('id')) {
        await client.query(
          `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${q(schema)}.${q(table)}), 1))
            WHERE pg_get_serial_sequence($1, 'id') IS NOT NULL`,
          [`${q(schema)}.${q(table)}`]
        );
      }
    }

    for (const t of restorable) await client.query(`ALTER TABLE ${q(schema)}.${q(t)} ENABLE TRIGGER USER`);
    await client.query('COMMIT');

    await logAction({
      userId:     req.user?.id,
      username:   req.user?.name ?? 'admin',
      action:     'backup_restore',
      resource:   'backup',
      resourceId: null,
      details:    { total_inserted: totalInserted, tables: restorable.length },
      req,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Restore complete. ${totalInserted} rows restored across ${restorable.length} tables.` +
        ' Passwords were kept for existing users; users that were not in the system before must reset their password.' +
        (unknown.length ? ` Ignored unknown tables: ${unknown.join(', ')}.` : ''),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    serverErr(res, err);
  } finally {
    client.release();
  }
};

module.exports = { exportBackup, restoreBackup };
