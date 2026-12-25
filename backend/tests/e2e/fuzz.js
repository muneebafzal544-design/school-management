// Sends every write route an empty body as the school admin. A correct server answers 4xx; a 500 is a bug.
const fs = require('fs');
const S = __dirname;
const routes = require('./routes.json').filter(r => r.m !== 'GET' && !/^\/(auth|schools|platform)\b/.test(r.p));
const base = 'http://localhost:5063/api/v1';

(async () => {
  const login = await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ school_code: 'E2E', username: 'admin', password: 'E2e-Pass-123' }) })).json();
  const token = login.data?.accessToken;
  if (!token) { console.log('login failed', JSON.stringify(login).slice(0, 200)); process.exit(1); }

  const order = { POST: 0, PUT: 1, PATCH: 2, DELETE: 3 };
  const jobs = routes.sort((a, b) => order[a.m] - order[b.m]).map(r => ({ ...r, url: r.p.replace(/:\w+\??/g, '1') }));
  const out = [];
  let i = 0;
  const start = Date.now();
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < jobs.length && Date.now() - start < 80000) {
      const j = jobs[i++];
      try {
        const r = await fetch(base + j.url, { method: j.m, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: j.m === 'DELETE' ? undefined : '{}', signal: AbortSignal.timeout(20000) });
        const t = await r.text();
        out.push({ m: j.m, p: j.p, s: r.status, h: r.status >= 500 ? t.slice(0, 220) : '' });
      } catch (e) { out.push({ m: j.m, p: j.p, s: 0, h: e.name }); }
    }
  }));
  fs.writeFileSync(__dirname + '/fuzz-result.json', JSON.stringify(out));
  const by = {}; out.forEach(x => by[Math.floor(x.s / 100) + 'xx'] = (by[Math.floor(x.s / 100) + 'xx'] || 0) + 1);
  console.log('done', out.length, 'of', jobs.length, JSON.stringify(by));
  for (const x of out.filter(x => x.s >= 500 || x.s === 0)) console.log(x.s, x.m, x.p, (x.h.match(/"detail":"([^"]*)"/) || [, x.h])[1].slice(0, 110));
  process.exit(0);
})();
