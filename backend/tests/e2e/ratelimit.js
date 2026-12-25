// Rate-limit counters must be shared between server instances (needs the throwaway DB)
if (!/127\.0\.0\.1:55432/.test(process.env.DATABASE_URL || '')) { console.log('Refusing: not the throwaway test database'); process.exit(1); }
process.env.VERCEL = '1';
const path = require('path');
const root = process.cwd();
const express = require(path.join(root, 'node_modules/express'));
const { rateLimit } = require(path.join(root, 'node_modules/express-rate-limit'));
const { PgRateLimitStore } = require(path.join(root, 'src/utils/pgRateLimitStore'));
const pool = require(path.join(root, 'src/db'));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x || ''); } };
const mkApp = () => { // a separate "serverless instance" with its own store object
  const a = express();
  a.use(rateLimit({ windowMs: 2000, limit: 3, store: new PgRateLimitStore('t:'), keyGenerator: () => 'same-ip', passOnStoreError: false, validate: false }));
  a.get('/', (_q, r) => r.send('ok')); return a;
};
(async () => {
  await pool.raw.query('DELETE FROM public.rate_limits WHERE key LIKE \'t:%\'').catch(() => {});
  const s1 = mkApp().listen(0), s2 = mkApp().listen(0);
  const get = (s) => fetch('http://127.0.0.1:' + s.address().port + '/').then((r) => r.status);
  const res = [await get(s1), await get(s2), await get(s1), await get(s2), await get(s1)];
  ok(JSON.stringify(res) === JSON.stringify([200, 200, 200, 429, 429]), 'limit of 3 is shared across two instances', res);
  await new Promise((r) => setTimeout(r, 2200));
  ok((await get(s2)) === 200, 'window resets');
  s1.close(); s2.close();
  console.log(`ratelimit: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('CRASH', e); process.exit(1); });
