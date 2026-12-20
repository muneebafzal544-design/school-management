// Super-admin controls applied to every school request: blocked IPs,
// suspended/expired schools, switched-off modules, and the activity log.
const db       = require('../db');
const AppError = require('../utils/AppError');
const { disabledFeatureFor } = require('../config/features');

const TTL = 30 * 1000;            // how long a change takes to reach every server
const SEEN_EVERY = 5 * 60 * 1000; // activity is written at most this often per user+IP

const schoolCache = new Map();    // schema -> { at, school }
const seen = new Map();           // school|ip|user -> timestamp
let blocked = { at: 0, ips: new Set() };

function clearPlatformCache() {
  schoolCache.clear();
  blocked = { at: 0, ips: new Set() };
}

async function isBlockedIp(ip) {
  if (Date.now() - blocked.at > TTL) {
    const { rows } = await db.raw.query('SELECT ip FROM public.blocked_ips');
    blocked = { at: Date.now(), ips: new Set(rows.map(r => r.ip)) };
  }
  return blocked.ips.has(ip);
}

async function getSchool(schema) {
  const hit = schoolCache.get(schema);
  if (hit && Date.now() - hit.at < TTL) return hit.school;
  const { rows: [school] } = await db.raw.query(
    `SELECT id, status, expires_at, disabled_features FROM public.schools WHERE 'school_' || slug = $1`,
    [schema]
  );
  schoolCache.set(schema, { at: Date.now(), school: school || null });
  return school || null;
}

async function recordActivity(school, req) {
  const username = String(req.user.username || req.user.id).slice(0, 100);
  const key = `${school.id}|${req.ip}|${username}`;
  if (Date.now() - (seen.get(key) || 0) < SEEN_EVERY) return;
  if (seen.size > 5000) seen.clear();
  seen.set(key, Date.now());
  await db.raw.query(
    `INSERT INTO public.school_activity (school_id, ip, username, role, user_agent)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (school_id, ip, username)
     DO UPDATE SET last_seen = NOW(), role = EXCLUDED.role, user_agent = EXCLUDED.user_agent`,
    [school.id, req.ip, username, req.user.role, (req.headers['user-agent'] || '').slice(0, 255)]
  );
}

const ipBlockedError = () =>
  new AppError('Access from your network has been blocked. Please contact support.', 403, 'IP_BLOCKED');

/** Login and other public auth routes: only the IP block applies. */
async function blockIp(req, _res, next) {
  try {
    if (await isBlockedIp(req.ip)) return next(ipBlockedError());
  } catch (err) {
    console.warn('[platformGuard] IP check skipped:', err.message);
  }
  next();
}

/** Runs after verifyToken. Super admins are never restricted. */
async function platformGuard(req, _res, next) {
  if (!req.user || req.user.is_super_admin) return next();
  let refusal = null;
  try {
    if (await isBlockedIp(req.ip)) {
      refusal = ipBlockedError();
    } else if (req.user.schema) {
      const school = await getSchool(req.user.schema);
      if (school && school.status !== 'active') {
        refusal = new AppError('School account is inactive. Please contact support.', 403, 'SCHOOL_INACTIVE');
      } else if (school?.expires_at && new Date(school.expires_at) < new Date()) {
        refusal = new AppError('Your subscription has expired. Please contact us to continue.', 403, 'TRIAL_EXPIRED');
      } else if (school) {
        const feature = disabledFeatureFor(req.originalUrl, school.disabled_features);
        if (feature) {
          refusal = new AppError(`${feature.label} is not enabled for your school.`, 403, 'FEATURE_DISABLED');
        }
        await recordActivity(school, req);
      }
    }
  } catch (err) {
    // A problem here must not take every school offline
    console.warn('[platformGuard] check skipped:', err.message);
  }
  next(refusal || undefined);
}

module.exports = { platformGuard, blockIp, clearPlatformCache };
