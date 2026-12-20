const db = require('../db');

const SENSITIVE = new Set(['password', 'password_hash', 'token', 'refresh_token', 'pin', 'secret']);

function sanitise(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k, SENSITIVE.has(k.toLowerCase()) ? '[REDACTED]' : v])
  );
}

async function logAudit(req, action, meta = {}) {
  try {
    const u = req.user || {};
    await db.query(
      `INSERT INTO audit_logs
         (user_id, username, action, resource, resource_id, details, ip_address, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        u.id       || null,
        u.username || null,
        action,
        meta.entity || null,
        parseInt(meta.entity_id, 10) || null,
        JSON.stringify({
          role:   u.role || null,
          method: req.method,
          path:   req.originalUrl,
          body:   sanitise(req.body || {}),
          ...meta,
        }),
        req.ip || null,
        req.headers?.['user-agent']?.slice(0, 250) || null,
      ]
    );
  } catch (err) {
    // Never crash the request due to audit failure
    if (process.env.NODE_ENV !== 'production') {
      console.error('[Audit] Failed to write log:', err.message);
    }
  }
}

module.exports = { logAudit };
