// Student/teacher caps set by the super admin are enforced
const B = 'http://127.0.0.1:5063/api/v1';
let T = '', R = '', pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x ? JSON.stringify(x).slice(0, 300) : ''); } };
const call = async (tok, m, p, b) => { const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j, d: j && j.data !== undefined ? j.data : j }; };
const post = (p, b) => call(T, 'POST', p, b);
const limits = async (ms, mt) => (await call(R, 'PATCH', '/schools/1', { plan: 'trial', status: 'active', expires_at: '2027-12-31', max_students: ms, max_teachers: mt })).s;
(async () => {
  T = (await (await fetch(B + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ school_code: 'E2E', username: 'admin', password: 'E2e-Pass-123' }) })).json()).data.accessToken;
  R = (await (await fetch(B + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'root', password: 'Root-Pass-123' }) })).json()).data.accessToken;
  const cls = (await post('/classes', { name: 'PL', grade: '1', section: 'P', academic_year: '2026-27' })).d.id;
  const stu = (n) => post('/students', { full_name: n, class_id: cls, gender: 'Male' });
  const active = async () => (await call(T, 'GET', '/students?limit=500&status=active')).j;

  ok((await limits(0, 5)) === 400, 'limit 0 rejected');
  ok((await limits(50, 10)) === 200, 'super admin sets 50 students / 10 teachers');
  let r = await stu('Cap One'); ok(r.s === 201, 'student 50/50 allowed', r.j); const keep = r.d.id;
  r = await stu('Cap Two'); ok(r.s === 403 && r.j.code === 'PLAN_LIMIT_EXCEEDED', 'student 51 blocked', r.j);
  ok(/50/.test(r.j.message), 'message names the limit', r.j.message);
  r = await post('/teachers', { full_name: 'Cap Teacher' }); ok(r.s === 403 && r.j.code === 'PLAN_LIMIT_EXCEEDED', 'teacher 11 blocked (10 allowed)', r.j);

  // a deleted student frees a seat; restoring it into a full school is blocked
  r = await call(T, 'DELETE', '/students/' + keep); ok(r.s === 200, 'delete frees a seat');
  r = await stu('Cap Three'); ok(r.s === 201, 'seat reused', r.j);
  r = await post('/students/' + keep + '/restore'); ok(r.s === 403, 'restore into full school blocked', r.j);

  ok((await limits(50, 11)) === 200, 'raise teacher cap to 11');
  r = await post('/teachers', { full_name: 'Cap Teacher' }); ok(r.s === 201, 'teacher allowed after raise (cache cleared at once)', r.j);
  r = await post('/teachers', { full_name: 'Cap Teacher 2' }); ok(r.s === 403, 'teacher 12 blocked');

  ok((await limits(1000, 100)) === 200, 'raise both caps');
  r = await post('/students/' + keep + '/restore'); ok(r.s === 200, 'restore works once there is room', r.j);
  console.log(`planlimits: ${pass} passed, ${fail} failed`);
})().catch((e) => { console.log('CRASH', e); process.exit(1); });
