/**
 * Per-record access guards. requireRole() answers "which kind of user";
 * these answer "whose record".
 */
const db       = require('../db');
const AppError = require('../utils/AppError');

const forbidden = () => new AppError('You can only access your own records.', 403, 'FORBIDDEN');
const sameId    = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * Students may only act on their own student id, parents only on their children's.
 * Other roles are left to requireRole().
 */
function requireOwnStudent(getStudentId) {
  return (req, _res, next) => {
    const role = req.user?.role;
    if (role === 'student') {
      return next(sameId(getStudentId(req), req.user.entity_id) ? undefined : forbidden());
    }
    if (role !== 'parent') return next();

    const studentId = String(getStudentId(req) ?? '');
    if (!/^\d+$/.test(studentId)) return next(forbidden());
    return db.query(
      'SELECT 1 FROM students WHERE id = $1 AND parent_user_id = $2 AND deleted_at IS NULL',
      [studentId, req.user.id]
    ).then(({ rows }) => next(rows.length ? undefined : forbidden()), next);
  };
}

const isPortalUser = (user) => user?.role === 'student' || user?.role === 'parent';

/**
 * SQL condition limiting a class_id column to the portal user's own class
 * (a parent: their children's classes). `param` is the placeholder number.
 */
function ownClassFilter(user, column, param) {
  const byParent = user.role === 'parent';
  return {
    sql: `${column} IN (SELECT class_id FROM students WHERE ${byParent ? 'parent_user_id' : 'id'} = $${param} AND deleted_at IS NULL)`,
    value: byParent ? user.id : user.entity_id,
  };
}

/** Students may only read their own quiz attempts. */
async function requireOwnAttempt(req, _res, next) {
  if (req.user?.role !== 'student') return next();
  try {
    const { rows } = await db.query('SELECT student_id FROM quiz_attempts WHERE id = $1', [req.params.id]);
    if (!sameId(rows[0]?.student_id, req.user.entity_id)) return next(forbidden());
    next();
  } catch (err) { next(err); }
}

/** Students may only update topics assigned to them or to their whole class. */
async function requireOwnTopic(req, _res, next) {
  if (req.user?.role !== 'student') return next();
  try {
    const { rows } = await db.query(
      `SELECT 1 FROM study_plan_topics t
         JOIN students s ON s.id = $2
        WHERE t.id = $1
          AND (t.student_id = s.id OR (t.student_id IS NULL AND t.class_id = s.class_id))`,
      [req.params.id, req.user.entity_id]
    );
    if (!rows.length) return next(forbidden());
    next();
  } catch (err) { next(err); }
}

/**
 * Admins and teachers see every bus. Anyone else must be its driver, the
 * student riding it, or that student's parent.
 */
function requireBusAccess(getBusId) {
  return async (req, _res, next) => {
    const { role, id, entity_id: entityId } = req.user || {};
    if (role === 'admin' || role === 'teacher') return next();
    try {
      const { rows } = await db.query(
        `SELECT 1 FROM buses WHERE id = $1 AND driver_user_id = $2
         UNION ALL
         SELECT 1 FROM student_transport st
           JOIN students s ON s.id = st.student_id
          WHERE st.bus_id = $1 AND st.status = 'active'
            AND (s.parent_user_id = $2 OR ($3::int IS NOT NULL AND s.id = $3::int))
         LIMIT 1`,
        // entity_id points at a student only for student and parent accounts
        [getBusId(req), id, role === 'student' || role === 'parent' ? entityId ?? null : null]
      );
      if (!rows.length) return next(forbidden());
      next();
    } catch (err) { next(err); }
  };
}

module.exports = { isPortalUser, ownClassFilter, requireOwnStudent, requireOwnAttempt, requireOwnTopic, requireBusAccess };
