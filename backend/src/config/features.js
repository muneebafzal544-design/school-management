// Modules a super admin can switch off for a school.
// api: route prefixes (without /api or /api/v1); pages: frontend paths.
const FEATURES = [
  { key: 'fees', label: 'Fees & Scholarships',
    api: ['/fees', '/installments', '/online-payments', '/scholarships'],
    pages: ['/fees', '/fee-installments', '/online-payments', '/scholarships', '/fee-analytics', '/parent-fee-ledger'] },
  { key: 'accounts', label: 'Salary, Expenses & Budget',
    api: ['/salary', '/expenses', '/income', '/budget', '/analytics'],
    pages: ['/salary', '/expenses', '/income', '/budget', '/analytics'] },
  { key: 'attendance', label: 'Attendance',
    api: ['/attendance', '/late-arrivals'],
    pages: ['/attendance', '/quick-attendance', '/qr-attendance', '/late-arrivals'] },
  { key: 'exams', label: 'Exams & Quizzes',
    api: ['/exams', '/board-exams', '/quizzes', '/papers', '/exam-seating'],
    pages: ['/exams', '/gradebook', '/board-exams', '/quizzes', '/exam-seating'] },
  { key: 'timetable', label: 'Timetable',
    api: ['/timetable', '/timetable-generator', '/substitutions'],
    pages: ['/timetable', '/timetable-generator', '/substitutions'] },
  { key: 'learning', label: 'Homework, Diary & Online Classes',
    api: ['/homework', '/homework-submissions', '/diary', '/syllabus', '/study-planner', '/online-classes'],
    pages: ['/homework', '/diary', '/syllabus', '/study-planner', '/online-classes'] },
  { key: 'communication', label: 'Messaging, Announcements & WhatsApp',
    api: ['/announcements', '/messages', '/chat', '/whatsapp', '/meetings', '/events', '/complaints', '/approvals'],
    pages: ['/announcements', '/messaging', '/parent-messages', '/class-chat', '/whatsapp', '/meetings', '/events', '/complaints', '/approvals'] },
  { key: 'transport', label: 'Transport & Tracking',
    api: ['/transport', '/tracking'],
    pages: ['/transport', '/live-tracking', '/driver-tracking'] },
  { key: 'staff', label: 'Support Staff & Leaves', api: ['/staff', '/leaves'], pages: ['/staff', '/leaves'] },
  { key: 'library', label: 'Library', api: ['/library'], pages: ['/library'] },
  { key: 'inventory', label: 'Inventory', api: ['/inventory'], pages: ['/inventory'] },
  { key: 'canteen', label: 'Canteen', api: ['/canteen'], pages: ['/canteen'] },
  { key: 'hostel', label: 'Hostel', api: ['/hostel'], pages: ['/hostel'] },
  { key: 'medical', label: 'Medical', api: ['/medical'], pages: ['/medical'] },
  { key: 'risk', label: 'At-Risk Students', api: ['/risk'], pages: ['/risk'] },
  { key: 'website', label: 'Website Builder', api: ['/website'], pages: ['/website-builder'] },
  { key: 'chatbot', label: 'AI Chatbot', api: ['/chatbot'], pages: [] },
  { key: 'backup', label: 'Backup & Restore', api: ['/backup'], pages: [] },
];

const under = (path, prefix) => path === prefix || path.startsWith(`${prefix}/`);

/** The disabled feature that owns this request path, if any. */
function disabledFeatureFor(url, disabledKeys = []) {
  const path = url.split('?')[0].replace(/^\/api(\/v1)?/, '').toLowerCase();
  return FEATURES.find(f => disabledKeys.includes(f.key) && f.api.some(p => under(path, p))) || null;
}

module.exports = { FEATURES, disabledFeatureFor };
