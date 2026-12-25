// Run from backend/ with DATABASE_URL pointing at the throwaway Docker database.
// Creates one super admin and one demo school (code E2E) with seeded data.
const path = require('path');
if (!/127\.0\.0\.1:55432/.test(process.env.DATABASE_URL || '')) { console.log('Refusing: DATABASE_URL is not the throwaway test database'); process.exit(1); }
process.env.VERCEL = '1';
const bcrypt = require(path.resolve('node_modules/bcryptjs'));
const db = require(path.resolve('src/db'));
const app = require(path.resolve('src/index.js'));

const server = app.listen(5062, async () => {
  const base = 'http://localhost:5062/api/v1';
  const post = async (url, body, token) => {
    const r = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) });
    return { s: r.status, ...(await r.json().catch(() => ({}))) };
  };
  try {
    await db.raw.query(`INSERT INTO public.super_admins (username, password, email) VALUES ('root', $1, 'root@example.com') ON CONFLICT DO NOTHING`,
      [await bcrypt.hash('Root-Pass-123', 10)]);
    const login = await post('/auth/login', { username: 'root', password: 'Root-Pass-123' });
    const token = login.data?.accessToken;
    console.log('super admin login', login.s);
    const school = await post('/schools', { name: 'E2E School', school_code: 'E2E', is_demo: true, admin_username: 'admin', admin_password: 'E2e-Pass-123' }, token);
    console.log('create school', school.s, school.message);
  } catch (e) { console.log('FAIL', e.message, e.cause && e.cause.message); }
  server.close(); process.exit(0);
});
