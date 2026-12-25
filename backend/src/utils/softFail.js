const logger = require('./logger');

/**
 * `.catch(softFail('parent feed: attendance', { rows: [] }))`
 * Keeps the page working when one optional query fails, but never silently:
 * the failure is logged, so a broken query shows up instead of an "empty" screen.
 */
const softFail = (label, fallback) => (err) => {
  logger.error({ err: err && err.message, label }, 'optional query failed — using fallback');
  return typeof fallback === 'function' ? fallback() : fallback;
};

module.exports = { softFail };
