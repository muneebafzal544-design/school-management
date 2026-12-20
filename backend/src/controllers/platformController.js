const db       = require('../db');
const AppError = require('../utils/AppError');
const { FEATURES } = require('../config/features');
const { clearPlatformCache } = require('../middleware/platformGuard');
const { logAction } = require('../middleware/auditLog');

const featureList = () => FEATURES.map(({ key, label }) => ({ key, label }));

// GET /api/features — modules switched off for the signed-in user's school
async function myFeatures(req, res) {
  let disabled = [];
  if (req.user.schema) {
    const { rows: [school] } = await db.raw.query(
      `SELECT disabled_features FROM public.schools WHERE 'school_' || slug = $1`, [req.user.schema]
    );
    disabled = school?.disabled_features || [];
  }
  const pages = FEATURES.filter(f => disabled.includes(f.key)).flatMap(f => f.pages);
  res.json({ success: true, disabled, pages });
}

// GET /api/platform/features
function listFeatures(_req, res) {
  res.json({ success: true, data: featureList() });
}

// PUT /api/platform/schools/:id/features   { disabled: ['canteen', ...] }
async function setSchoolFeatures(req, res) {
  const { disabled } = req.body;
  if (!Array.isArray(disabled)) throw new AppError('disabled must be a list', 400);
  const known = new Set(FEATURES.map(f => f.key));
  const clean = [...new Set(disabled)].filter(k => known.has(k));
  const { rows: [school] } = await db.raw.query(
    `UPDATE public.schools SET disabled_features = $1 WHERE id = $2 RETURNING id, disabled_features`,
    [clean, req.params.id]
  );
  if (!school) throw new AppError('School not found', 404);
  clearPlatformCache();
  logAction({ userId: req.user.id, username: req.user.username, action: 'SET_SCHOOL_FEATURES', resource: 'platform', req });
  res.json({ success: true, data: school });
}

// GET /api/platform/schools/:id/activity — who used this school, from where
async function schoolActivity(req, res) {
  const { rows } = await db.raw.query(
    `SELECT a.ip, a.username, a.role, a.user_agent, a.first_seen, a.last_seen,
            (b.ip IS NOT NULL) AS blocked
     FROM public.school_activity a
     LEFT JOIN public.blocked_ips b ON b.ip = a.ip
     WHERE a.school_id = $1
     ORDER BY a.last_seen DESC
     LIMIT 200`,
    [req.params.id]
  );
  res.json({ success: true, data: rows });
}

// GET /api/platform/blocked-ips
async function listBlockedIps(_req, res) {
  const { rows } = await db.raw.query('SELECT * FROM public.blocked_ips ORDER BY created_at DESC');
  res.json({ success: true, data: rows });
}

// POST /api/platform/blocked-ips   { ip, reason }
async function blockAddress(req, res) {
  const ip = String(req.body.ip || '').trim();
  if (!require('net').isIP(ip)) throw new AppError('Enter a valid IP address', 400);
  if (ip === req.ip) throw new AppError('This is your own IP address, blocking it would lock you out', 400);
  await db.raw.query(
    `INSERT INTO public.blocked_ips (ip, reason) VALUES ($1, $2)
     ON CONFLICT (ip) DO UPDATE SET reason = EXCLUDED.reason`,
    [ip, String(req.body.reason || '').slice(0, 255) || null]
  );
  clearPlatformCache();
  logAction({ userId: req.user.id, username: req.user.username, action: 'BLOCK_IP', resource: 'platform', req });
  res.json({ success: true });
}

// DELETE /api/platform/blocked-ips/:ip
async function unblockAddress(req, res) {
  await db.raw.query('DELETE FROM public.blocked_ips WHERE ip = $1', [req.params.ip]);
  clearPlatformCache();
  logAction({ userId: req.user.id, username: req.user.username, action: 'UNBLOCK_IP', resource: 'platform', req });
  res.json({ success: true });
}

module.exports = { myFeatures, listFeatures, setSchoolFeatures, schoolActivity, listBlockedIps, blockAddress, unblockAddress };
