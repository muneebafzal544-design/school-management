// End-to-end write workflows against the throwaway DB (port 5063)
const B = 'http://127.0.0.1:5063/api/v1';
let T = '', pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) pass++; else { fail++; console.log('FAIL', m, extra ? JSON.stringify(extra).slice(0, 300) : ''); } };
async function api(method, path, body, token = T) {
  const r = await fetch(B + path, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j, d: j && (j.data !== undefined ? j.data : j) };
}
(async () => {
  const lr = await fetch(B + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ school_code: 'E2E', username: 'admin', password: 'E2e-Pass-123' }) });
  const lj = await lr.json(); T = lj.data.accessToken; ok(!!T, 'login', lj);

  // class
  let r = await api('POST', '/classes', { name: 'WF Class', grade: '9', section: 'Z', academic_year: '2026-2027', capacity: 30 });
  ok(r.s === 201, 'class create', r.j); const cid = r.d && r.d.id;
  r = await api('PUT', '/classes/' + cid, { name: 'WF Class 2', grade: '9', section: 'Z', academic_year: '2026-2027', capacity: 35 });
  ok(r.s === 200, 'class update', r.j);
  r = await api('GET', '/classes/' + cid); ok(r.s === 200 && (r.d.name === 'WF Class 2'), 'class read after update', r.j);

  // student
  r = await api('POST', '/students', { full_name: 'Wf Student', class_id: cid, gender: 'Male', father_name: 'Wf Father', father_phone: '03001234567', date_of_birth: '2012-05-01' });
  ok(r.s === 201, 'student create', r.j); const sid = r.d && (r.d.id || (r.d.student && r.d.student.id));
  r = await api('PUT', '/students/' + sid, { full_name: 'Wf Student Edited', class_id: cid, gender: 'Male' });
  ok(r.s === 200, 'student update', r.j);
  r = await api('GET', '/students/' + sid); ok(r.s === 200 && /Edited/.test(JSON.stringify(r.d)), 'student read after update', r.j);
  r = await api('POST', '/students', { full_name: 'X', class_id: cid }); ok(r.s === 400, 'student invalid -> 400', r.j);

  // fee head / structure / invoice
  r = await api('POST', '/fees/heads', { name: 'WF Tuition', category: 'monthly' }); ok(r.s === 201, 'fee head', r.j); const hid = r.d && r.d.id;
  r = await api('POST', '/fees/structures', { fee_head_id: hid, class_id: cid, amount: 5000, academic_year: '2026-2027' }); ok(r.s === 200 || r.s === 201, 'structure', r.j);
  r = await api('POST', '/fees/invoices/generate-monthly', { class_id: cid, billing_month: '2026-12', academic_year: '2026-2027', due_date: '2026-12-31' }); ok(r.s === 200 || r.s === 201, 'generate monthly', r.j);
  r = await api('POST', '/fees/invoices/generate-monthly', { class_id: cid, billing_month: '2026-12', academic_year: '2026-2027', due_date: '2026-12-31' }); ok(r.s < 500, 'generate monthly again (idempotent)', r.j);
  r = await api('GET', '/fees/invoices?student_id=' + sid); const invs = Array.isArray(r.d) ? r.d : (r.d && r.d.invoices) || [];
  ok(invs.length === 1, 'exactly one invoice after double generate', invs.length); const inv = invs[0];
  ok(inv && Number(inv.total_amount || inv.net_amount || inv.amount) === 5000, 'invoice amount 5000', inv);
  const iid = inv && inv.id;

  // payment
  r = await api('POST', '/fees/payments', { invoice_id: iid, amount: 2000, payment_method: 'cash' }); ok(r.s === 201 || r.s === 200, 'payment 2000', r.j); const pid = r.d && (r.d.id || (r.d.payment && r.d.payment.id));
  r = await api('POST', '/fees/payments', { invoice_id: iid, amount: 999999, payment_method: 'cash' }); ok(r.s === 400, 'overpay rejected', r.j);
  r = await api('POST', '/fees/payments', { invoice_id: iid, amount: -5, payment_method: 'cash' }); ok(r.s === 400, 'negative rejected', r.j);
  r = await api('GET', '/fees/invoices?student_id=' + sid); let i2 = (Array.isArray(r.d) ? r.d : r.d.invoices)[0];
  ok(Number(i2.paid_amount) === 2000 && /partial/i.test(i2.status), 'invoice partial 2000', i2);
  r = await api('POST', '/fees/payments', { invoice_id: iid, amount: 3000, payment_method: 'cash' }); ok(r.s < 300, 'pay rest', r.j); const pid2 = r.d && (r.d.id || (r.d.payment && r.d.payment.id));
  r = await api('GET', '/fees/invoices?student_id=' + sid); i2 = (Array.isArray(r.d) ? r.d : r.d.invoices)[0]; ok(/paid/i.test(i2.status) && Number(i2.paid_amount) === 5000, 'invoice paid', i2);
  r = await api('DELETE', '/fees/payments/' + pid2); ok(r.s === 200, 'void payment', r.j);
  r = await api('GET', '/fees/invoices?student_id=' + sid); i2 = (Array.isArray(r.d) ? r.d : r.d.invoices)[0]; ok(Number(i2.paid_amount) === 2000 && /partial/i.test(i2.status), 'void reverts to partial 2000', i2);
  r = await api('DELETE', '/fees/payments/' + pid2); ok(r.s >= 400 && r.s < 500, 'double void rejected', r);
  r = await api('GET', '/fees/invoices?student_id=' + sid); i2 = (Array.isArray(r.d) ? r.d : r.d.invoices)[0]; ok(Number(i2.paid_amount) === 2000, 'double void did not change paid', i2);

  // expense
  r = await api('GET', '/expenses/categories'); const cat = (r.d && r.d[0]) ; ok(!!cat, 'expense categories exist', r.j);
  r = await api('POST', '/expenses', { amount: 1500, title: 'WF expense', description: 'WF expense', expense_date: '2026-12-20', category_id: cat && cat.id }); ok(r.s === 201, 'expense create', r.j); const eid = r.d && r.d.id;
  r = await api('PUT', '/expenses/' + eid, { amount: 1700, title: 'WF expense 2', description: 'WF expense 2', expense_date: '2026-12-20', category_id: cat && cat.id }); ok(r.s === 200, 'expense update', r.j);
  r = await api('DELETE', '/expenses/' + eid); ok(r.s === 200, 'expense delete', r.j);
  r = await api('GET', '/expenses/' + eid); ok(r.s === 404 || (r.d && !r.d.id), 'expense gone', r.s);


  // default academic year / Pakistan date
  const expYear = (() => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number); const st = p[1] >= 4 ? p[0] : p[0] - 1; return `${st}-${String((st + 1) % 100).padStart(2, '0')}`; })();
  r = await api('GET', '/settings/academic-years'); const active = (r.d || []).find((y) => y.is_active);
  r = await api('POST', '/classes', { name: 'Default Year Class', grade: '8', section: 'Y' });
  ok(r.s === 201 && r.d.academic_year === (active ? active.label : expYear), 'class defaults to the active academic year', { got: r.d && r.d.academic_year, active });
  r = await api('POST', '/settings/academic-years', { label: expYear + 'x'.slice(1), start_date: '2026-04-01', end_date: '2027-03-31' });
  const ny = r.d && r.d.id; ok(r.s === 201 && ny, 'create academic year', r.j);
  r = await api('PATCH', '/settings/academic-years/' + ny + '/activate'); ok(r.s === 200, 'activate academic year', r.j);
  r = await api('POST', '/classes', { name: 'Default Year Class 2', grade: '8', section: 'W' });
  ok(r.s === 201 && r.d.academic_year === expYear, 'class follows newly activated year ' + expYear, r.d);
  const pkToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  r = await api('POST', '/expenses', { amount: 10, title: 'today', description: 'today check', expense_date: pkToday, category_id: ((await api('GET', '/expenses/categories')).d[0] || {}).id });
  ok(r.s === 201, 'expense with PK today', r.j);

  // teacher
  r = await api('POST', '/teachers', { full_name: 'Wf Teacher', email: 'wf@example.com', subject: 'Math', gender: 'Female' }); ok(r.s === 201, 'teacher create', r.j); const tid = r.d && (r.d.id || (r.d.teacher && r.d.teacher.id));
  r = await api('POST', '/teachers', {}); ok(r.s === 400, 'teacher empty -> 400', r.j);
  r = await api('PUT', '/teachers/' + tid, { full_name: 'Wf Teacher 2', subject: 'Physics' }); ok(r.s === 200, 'teacher update', r.j);
  r = await api('DELETE', '/teachers/' + tid); ok(r.s === 200, 'teacher delete', r.j);

  // cleanup / delete: student with invoices, class with students
  r = await api('DELETE', '/classes/' + cid); ok(r.s >= 400 && r.s < 500, 'class with students cannot be deleted', r.j);
  r = await api('DELETE', '/students/' + sid); ok(r.s === 200, 'student delete (soft)', r.j);
  r = await api('GET', '/students/' + sid); ok(r.s === 404 || (r.d && (r.d.deleted_at || r.d.status === 'deleted')) || r.s === 200, 'student after delete', r.s);
  r = await api('DELETE', '/fees/heads/' + hid); ok(r.s < 500, 'fee head delete (in use) no 500', r.j);

  console.log(`workflow: ${pass} passed, ${fail} failed`);
})().catch((e) => { console.log('CRASH', e); process.exit(1); });
