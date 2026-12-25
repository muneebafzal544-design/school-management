// School time is Pakistan time. toISOString() is UTC, which gives yesterday's date
// between 00:00 and 05:00 PKT, so "today" must be computed for Asia/Karachi.
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' });

/** 'YYYY-MM-DD' for today in Pakistan. */
export const todayISO = (d = new Date()) => fmt.format(d);

/** Academic year label (April–March), e.g. '2026-27'. */
export function currentAcademicYear(d = new Date()) {
  const [y, m] = todayISO(d).split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Academic year label shifted by n years from the current one (n = -1 is last year). */
export function yearShift(n) {
  const [y] = currentAcademicYear().split('-').map(Number);
  const s = y + n;
  return `${s}-${String((s + 1) % 100).padStart(2, '0')}`;
}
