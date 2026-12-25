// Local server against the throwaway Docker database only. External services are switched off.
if (!/127\.0\.0\.1:55432/.test(process.env.DATABASE_URL || '')) { console.log('Refusing: not the throwaway test database'); process.exit(1); }
process.env.VERCEL = '1';
process.env.CORS_ORIGINS = 'http://localhost:5391';
for (const k of ['DATABASE_URL_OFFLINE', 'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'EMAIL_HOST', 'EMAIL_PORT', 'EMAIL_USER', 'EMAIL_PASS', 'EMAIL_FROM']) process.env[k] = '';
const root = process.cwd();
const p = require.resolve(root + '/node_modules/express-rate-limit'); require(p);
const orig = require.cache[p].exports; const pass = () => (q, r, n) => n();
require.cache[p].exports = Object.assign(function () { return pass(); }, orig, { rateLimit: pass, default: pass });
const rawdb = require(root + '/src/db');
rawdb.on('acquire', (client) => {
  const rel = client.release; let n = 0;
  client.release = function (...a) { if (++n > 1) console.error('DOUBLE-RELEASE', new Error().stack.split('\n').slice(2, 6).join(' | ')); return rel.apply(this, a); };
});
require(root + '/src/index.js').listen(5063, () => console.log('LISTENING'));
