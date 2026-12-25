const pool = require('../db');
const { academicYearFor } = require('./pkTime');

/**
 * The year a record belongs to when the request does not say: the school's
 * active academic year (settings / academic_years), else the Apr–Mar year of today.
 */
async function defaultAcademicYear() {
  try {
    const { rows: [s] } = await pool.query(`SELECT value FROM settings WHERE key='active_academic_year'`);
    if (s && s.value) return String(s.value);
    const { rows: [y] } = await pool.query(`SELECT label FROM academic_years WHERE is_active = TRUE LIMIT 1`);
    if (y && y.label) return String(y.label);
  } catch { /* tables may not exist yet */ }
  return academicYearFor();
}

module.exports = { defaultAcademicYear };
