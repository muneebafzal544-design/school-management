// Every GET route as the E2E admin: expects no 500 (SQL errors) and no hangs.
const B = 'http://127.0.0.1:5063/api/v1';
const routes = require('./routes.json').filter((r) => r.m === 'GET' && !/^\/(auth|schools|platform|backup)\b/.test(r.p));
(async () => {
  const l = await (await fetch(B + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ school_code: 'E2E', username: 'admin', password: 'E2e-Pass-123' }) })).json();
  const h = { authorization: 'Bearer ' + l.data.accessToken };
  const bad = []; const cnt = {};
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < routes.length) {
      const r = routes[i++]; const url = B + r.p.replace(/:\w+/g, '1');
      try {
        const res = await fetch(url, { headers: h, signal: AbortSignal.timeout(25000) });
        cnt[res.status] = (cnt[res.status] || 0) + 1;
        if (res.status >= 500) bad.push(res.status + ' ' + r.p + ' ' + (await res.text()).slice(0, 160));
      } catch (e) { bad.push('ERR ' + r.p + ' ' + e.message); }
    }
  }));
  console.log(JSON.stringify(cnt)); bad.forEach((b) => console.log(b));
})();
