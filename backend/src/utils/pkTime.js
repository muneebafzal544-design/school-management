// School time is Pakistan time (UTC+5, no DST). Servers (Vercel) run in UTC, so
// `new Date().toISOString().slice(0,10)` is the wrong day from 00:00 to 05:00 PKT.
const TZ = 'Asia/Karachi';
const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const partsFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short' });
const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** 'YYYY-MM-DD' for today (or for the given instant) in Pakistan. */
function todayPK(d = new Date()) { return dateFmt.format(d); }

/** { year, month (1-12), day, hour, minute, dow (0=Sun) } in Pakistan time. */
function nowPK(d = new Date()) {
  const o = {};
  for (const p of partsFmt.formatToParts(d)) o[p.type] = p.value;
  return { year: +o.year, month: +o.month, day: +o.day, hour: +o.hour % 24, minute: +o.minute, dow: DOW[o.weekday] };
}

/** Academic year label for a date: April–March, e.g. '2026-27'. */
function academicYearFor(d = new Date()) {
  const { year, month } = nowPK(d);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

module.exports = { todayPK, nowPK, academicYearFor, TZ };
