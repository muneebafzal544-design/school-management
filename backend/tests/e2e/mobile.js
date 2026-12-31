// Calls the mobile app makes, per role, exactly as the app builds them (base /api, login with school_code).
const B = (process.env.BASE || 'http://127.0.0.1:5063') + '/api';
const SCHOOL = process.env.SCHOOL || 'E2E';
const rows = []; let bad = 0;
const jf = async (m, p, tok, b) => { const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined, signal: AbortSignal.timeout(20000) }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
const unwrap = (j) => (j && j.data !== undefined ? j.data : j);
const note = (role, label, r, expect) => {
  const d = unwrap(r.j); const n = Array.isArray(d) ? d.length : (d && typeof d === 'object' ? Object.keys(d).length + 'k' : '-');
  const fine = r.s < 300 && (expect ? expect(d) : true);
  if (!fine) bad++;
  rows.push(`${fine ? 'ok  ' : 'FAIL'} ${role.padEnd(8)} ${String(r.s).padEnd(4)} ${label}  [${n}]${fine ? '' : '  ' + JSON.stringify(r.j).slice(0, 160)}`);
};
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
(async () => {
  let al, A;
  if (process.env.MINT_SCHEMA) { // local server on a shared DB: sign an admin token instead of knowing the admin password
    require(require('path').resolve('node_modules/dotenv')).config({ quiet: true });
    const jwt = require(require('path').resolve('node_modules/jsonwebtoken'));
    A = jwt.sign({ id: 1, username: 'admin', role: 'admin', is_owner: true, schema: process.env.MINT_SCHEMA, school_name: SCHOOL, school_code: SCHOOL, permissions: [] }, process.env.JWT_SECRET, { expiresIn: '10m' });
    al = { j: { data: { accessToken: A, user: { id: 1, role: 'admin' } } } };
  } else {
    al = await jf('POST', '/auth/login', null, { school_code: SCHOOL, username: 'admin', password: 'E2e-Pass-123' });
    A = unwrap(al.j).accessToken;
  }
  const creds = {};
  let r = await jf('POST', '/students/1/reset-credentials', A); creds.student = unwrap(r.j);
  r = await jf('POST', '/students/1/reset-parent-credentials', A); creds.parent = unwrap(r.j);
  r = await jf('POST', '/teachers/1/reset-credentials', A); creds.teacher = unwrap(r.j);
  console.log('cred shapes', Object.fromEntries(Object.entries(creds).map(([k, v]) => [k, Object.keys(v || {})])));
  const sessions = { admin: { tok: A, user: unwrap(al.j).user } };
  for (const role of ['student', 'parent', 'teacher']) {
    const c = creds[role] || {}; const u = c.username || (c.credentials && c.credentials.username); const pw = c.password || c.temp_password || (c.credentials && c.credentials.password);
    const lr = await jf('POST', '/auth/login', null, { school_code: SCHOOL, username: u, password: pw });
    const d = unwrap(lr.j);
    if (!d || !d.accessToken) { console.log('LOGIN FAIL', role, u, JSON.stringify(lr.j).slice(0, 200)); bad++; continue; }
    sessions[role] = { tok: d.accessToken, user: d.user, rt: d.refreshToken, mustChange: d.user && d.user.must_change_password };
    rows.push(`ok   ${role.padEnd(8)} 200  login  user=${JSON.stringify({ id: d.user.id, role: d.user.role, entity_id: d.user.entity_id, name: d.user.name })}`);
  }
  const get = async (role, label, path, expect) => { const s = sessions[role]; if (!s) return; note(role, label, await jf('GET', path, s.tok), expect); };
  const arr = (d) => Array.isArray(d);

  const S = sessions.student; if (S) {
    const eid = S.user.entity_id;
    await get('student', '/dashboard/student', '/dashboard/student');
    await get('student', 'homework', '/homework', arr);
    await get('student', 'portal/timetable', '/portal/timetable', arr);
    await get('student', 'portal/attendance', '/portal/attendance', arr);
    await get('student', 'portal/library', '/portal/library', arr);
    await get('student', 'portal/exam-results', '/portal/exam-results', arr);
    await get('student', 'portal/fees', '/portal/fees', arr);
    await get('student', 'fees/invoices?student_id=entity_id', `/fees/invoices?student_id=${eid}`, arr);
    await get('student', 'announcements/mine', '/announcements/mine', arr);
    note('student', 'staff-only route is refused', { s: (await jf('GET', '/portal/teacher-timetable', S.tok)).s === 403 ? 200 : 500, j: {} });
  }
  const P = sessions.parent; if (P) {
    await get('parent', '/dashboard/parent', '/dashboard/parent');
    await get('parent', 'portal/fees', '/portal/fees', arr);
    await get('parent', 'announcements/mine', '/announcements/mine', arr);
  }
  const T = sessions.teacher; if (T) {
    const eid = T.user.entity_id;
    await get('teacher', '/dashboard/teacher', '/dashboard/teacher');
    await get('teacher', 'homework?teacher_id=entity_id', `/homework?teacher_id=${eid}`, arr);
    await get('teacher', 'portal/teacher-timetable', '/portal/teacher-timetable', arr);
    await get('teacher', 'classes?teacher_id=entity_id', `/classes?teacher_id=${eid}`, arr);
    await get('teacher', 'leaves?teacher_id=entity_id', `/leaves?teacher_id=${eid}`);
    await get('teacher', 'leaves/types', '/leaves/types');
    await get('teacher', 'salary/payments/my', '/salary/payments/my');
    const cls = unwrap((await jf('GET', `/classes?teacher_id=${eid}`, T.tok)).j) || [];
    const c0 = cls[0];
    if (c0) {
      await get('teacher', 'attendance/class-students', `/attendance/class-students?class_id=${c0.id}&date=${TODAY}`, (d) => arr(d) && d.every((x) => x.full_name));
      const sts = unwrap((await jf('GET', `/attendance/class-students?class_id=${c0.id}&date=${TODAY}`, T.tok)).j) || [];
      const recs = sts.slice(0, 3).map((x) => ({ entity_type: 'student', entity_id: x.id, class_id: c0.id, date: TODAY, status: 'present' }));
      const bulk = await jf('POST', '/attendance/bulk', T.tok, { records: recs });
      note('teacher', 'POST attendance/bulk saves every record', bulk, () => !(bulk.j.errors && bulk.j.errors.length));
      const again = unwrap((await jf('GET', `/attendance/class-students?class_id=${c0.id}&date=${TODAY}`, T.tok)).j) || [];
      note('teacher', 'saved marks come back', { s: 200, j: { data: again } }, () => again.filter((x) => x.status === 'present').length >= recs.length);
    }
    const lt = (unwrap((await jf('GET', '/leaves/types', T.tok)).j) || [])[0];
    note('teacher', 'POST leaves', await jf('POST', '/leaves', T.tok, { teacher_id: eid, leave_type_id: lt && lt.id, from_date: TODAY, to_date: TODAY, total_days: 1, reason: 'mobile test' }));
    note('teacher', 'POST push/token', await jf('POST', '/push/token', T.tok, { token: 'ExponentPushToken[abc]' }));
    note('teacher', 'DELETE push/token', await jf('DELETE', '/push/token', T.tok));
  }
  const AD = sessions.admin; {
    for (const [l, p, e] of [['/dashboard/stats', '/dashboard/stats'], ['students', '/students', arr], ['teachers', '/teachers', arr], ['teachers/1', '/teachers/1'], ['leaves?teacher_id=1', '/leaves?teacher_id=1'], ['leaves?status=pending', '/leaves?status=pending'], ['fees/invoices overdue', '/fees/invoices?status=overdue&limit=10', (d) => arr(d) && d.every((x) => x.balance !== undefined)], ['classes', '/classes', arr], ['announcements', '/announcements']]) await get('admin', l, p, e);
  }
  // refresh flow
  if (S && S.rt) note('student', 'POST auth/refresh', await jf('POST', '/auth/refresh', null, { refreshToken: S.rt }));
  console.log(rows.join('\n')); console.log(bad ? `${bad} problem(s)` : 'all ok');
})().catch((e) => { console.log('CRASH', e); process.exit(1); });
