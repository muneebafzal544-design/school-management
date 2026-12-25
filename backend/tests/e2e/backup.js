// Backup export/restore round trip on the throwaway DB
const B = 'http://127.0.0.1:5063/api/v1';
let T = '', pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x ? JSON.stringify(x).slice(0, 300) : ''); } };
const api = async (m, p, b) => { const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + T }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j, d: j && j.data !== undefined ? j.data : j }; };
const login = async () => (await (await fetch(B + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ school_code: 'E2E', username: 'admin', password: 'E2e-Pass-123' }) })).json());
(async () => {
  T = (await login()).data.accessToken;
  let r = await api('GET', '/backup/export'); const bk = r.j;
  const names = Object.keys(bk.tables || {});
  ok(r.s === 200 && names.length > 120, 'export covers most tables: ' + names.length, r.s);
  ok(!JSON.stringify(bk.tables.users).includes('"password"'), 'no password hashes in export');
  ok(bk.tables.students.length === 49 && bk.tables.fee_invoices.length >= 49, 'students + invoices exported', bk.total_rows);
  ok(!names.includes('refresh_tokens') && !names.includes('super_admins'), 'no sessions / platform tables');

  // change data after the backup
  const sid = bk.tables.students[0].id;
  r = await api('DELETE', '/students/' + sid); ok(r.s === 200, 'delete student after backup');
  r = await api('POST', '/classes', { name: 'Added after backup', grade: '7', section: 'Q', academic_year: '2026-27' }); ok(r.s === 201, 'add class after backup');
  const nClassesAfter = ((await api('GET', '/classes')).d || []).length;

  r = await api('POST', '/backup/restore', { confirm: 'NO', tables: bk.tables }); ok(r.s === 400, 'restore needs confirm');
  const partial = { students: bk.tables.students };
  r = await api('POST', '/backup/restore', { confirm: 'RESTORE', tables: partial }); ok(r.s === 400 && /missing tables/.test(r.j.message), 'partial backup refused', r.j);
  r = await api('POST', '/backup/restore', { confirm: 'RESTORE', tables: bk.tables }); ok(r.s === 200, 'restore ok', r.j);

  // old token was truncated away (sessions cleared) but the access token is still valid until expiry; password must still work
  const l2 = await login(); ok(l2.success && l2.data.accessToken, 'admin can log in after restore (password kept)', l2);
  T = l2.data.accessToken;
  r = await api('GET', '/students/' + sid); ok(r.s === 200 && !r.d.deleted_at, 'deleted student is back', r.j);
  r = await api('GET', '/backup/export'); const after = r.j.tables;
  ok(after.classes.length === bk.tables.classes.length && !after.classes.some((c) => c.name === 'Added after backup'), 'class added after backup is gone');
  const diff = Object.keys(bk.tables).filter((t) => !['audit_logs', 'notifications', 'users'].includes(t) && JSON.stringify(after[t]) !== JSON.stringify(bk.tables[t]));
  ok(diff.length === 0, 'every table equals the backup (except audit log)', diff.map((t) => { const a = bk.tables[t], b = after[t]; if (a.length !== b.length) return t + ' len ' + a.length + '/' + b.length; const i = a.findIndex((x, k) => JSON.stringify(x) !== JSON.stringify(b[k])); return t + ' ' + Object.keys(a[i]).filter((k) => JSON.stringify(a[i][k]) !== JSON.stringify(b[i][k])).map((k) => k + ':' + JSON.stringify(a[i][k]) + '->' + JSON.stringify(b[i][k])).join(','); }));
  // new inserts after restore must not collide with restored ids
  r = await api('POST', '/classes', { name: 'After restore', grade: '7', section: 'R', academic_year: '2026-27' }); ok(r.s === 201, 'insert after restore (sequences ok)', r.j);
  r = await api('POST', '/students', { full_name: 'After Restore', class_id: r.d && r.d.id, gender: 'Male' }); ok(r.s === 201, 'student insert after restore', r.j);
  console.log(`backup: ${pass} passed, ${fail} failed`);
})().catch((e) => { console.log('CRASH', e); process.exit(1); });
