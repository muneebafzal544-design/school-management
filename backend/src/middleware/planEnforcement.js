const db = require('../db');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

// Limits of a school: its active subscription plan if it has one, otherwise the
// per-school caps the super admin sets (schools.max_students / max_teachers).
// Cached briefly per schema; clearPlanCache() is called when the super admin edits a school.
const cache = new Map();
const TTL = 60 * 1000;

const clearPlanCache = () => cache.clear();

async function getPlanLimits(schema) {
  const cached = cache.get(schema);
  if (cached && Date.now() - cached.ts < TTL) return cached.data;

  const { rows: [row] } = await db.raw.query(
    `SELECT COALESCE(sp.max_students, s.max_students) AS max_students,
            COALESCE(sp.max_teachers, s.max_teachers) AS max_teachers,
            COALESCE(sp.features, '{}') AS features
       FROM public.schools s
       LEFT JOIN public.school_subscriptions ss
              ON ss.school_id = s.id AND ss.status = 'active' AND (ss.expires_at IS NULL OR ss.expires_at > NOW())
       LEFT JOIN public.subscription_plans sp ON sp.id = ss.plan_id
      WHERE 'school_' || s.slug = $1`,
    [schema]
  );
  const data = row || null; // unknown school (legacy public schema): no limits
  cache.set(schema, { data, ts: Date.now() });
  return data;
}

const COUNTS = {
  students: { sql: `SELECT COUNT(*)::int AS n FROM students WHERE status = 'active' AND deleted_at IS NULL`, limitKey: 'max_students', label: 'Student' },
  teachers: { sql: `SELECT COUNT(*)::int AS n FROM teachers WHERE status = 'active'`, limitKey: 'max_teachers', label: 'Teacher' },
};

/**
 * Throws a 403 if adding `adding` more students/teachers would pass the school's limit.
 * A failing limit lookup must not block a school's daily work, so it is logged and allowed.
 */
async function assertCapacity(schema, kind, adding = 1) {
  if (!schema || schema === 'public') return;
  const c = COUNTS[kind];
  let limits, n;
  try {
    limits = await getPlanLimits(schema);
    if (!limits) return;
    ({ rows: [{ n }] } = await db.query(c.sql));
  } catch (err) {
    logger.error({ err: err.message, schema, kind }, 'plan limit check failed — allowing the request');
    return;
  }
  const max = limits[c.limitKey];
  if (max != null && n + adding > max) {
    throw new AppError(
      `${c.label} limit reached: this school is allowed ${max} active ${kind} and has ${n}` +
        (adding > 1 ? ` (adding ${adding} more would pass the limit)` : '') + '. Please upgrade the plan or contact support.',
      403,
      'PLAN_LIMIT_EXCEEDED'
    );
  }
}

const guard = (kind) => (req, _res, next) => assertCapacity(req.user?.schema, kind, 1).then(() => next(), next);
const enforceStudentLimit = guard('students');
const enforceTeacherLimit = guard('teachers');

/**
 * Check if a specific feature is enabled on the plan (only for schools with a plan).
 * Usage: router.post('/bulk', requireFeature('whatsapp_bulk'), handler)
 */
function requireFeature(featureKey) {
  return (req, _res, next) => {
    const schema = req.user?.schema;
    if (!schema || schema === 'public') return next();
    getPlanLimits(schema).then((limits) => {
      const features = limits && Array.isArray(limits.features) ? limits.features : [];
      if (limits && features.length && !features.includes(featureKey)) {
        return next(new AppError(`This feature (${featureKey}) requires a higher plan. Please upgrade.`, 403, 'FEATURE_NOT_AVAILABLE'));
      }
      next();
    }).catch(() => next());
  };
}

module.exports = { enforceStudentLimit, enforceTeacherLimit, requireFeature, assertCapacity, clearPlanCache };
