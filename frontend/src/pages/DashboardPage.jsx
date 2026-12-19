import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, ClipboardCheck, RefreshCw, Users, Wallet, GraduationCap, UserCheck,
  Banknote, BookOpen, Library, AlertTriangle, DollarSign, CheckCircle2, ChevronRight,
  CalendarDays, Megaphone, FileBarChart2,
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Skeleton } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useDashboard, useDashboardStats } from '../hooks/useDashboard';
import { formatDate, classifyApiError, getInitials } from '../utils';

const PKR = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
const compact = (n) => Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0);

// Chart series colours, validated for colour-blind separation in both modes.
const SERIES = { light: { fees: '#2563eb', expenses: '#eb6834' }, dark: { fees: '#3987e5', expenses: '#d95926' } };

const TINT = {
  blue:   'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  green:  'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber:  'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  red:    'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300',
  violet: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
};

const MUTED = 'text-slate-500 dark:text-slate-400';
const INK = 'text-slate-900 dark:text-white';
const LINE = 'border-slate-100 dark:border-slate-800';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function Kpi({ icon: Icon, tint, label, value, note, pct, onClick }) {
  return (
    <button onClick={onClick} className="text-left">
      <Card className="h-full p-4 sm:p-5 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
        <div className="flex items-center justify-between gap-2">
          <p className={`text-[13px] font-medium ${MUTED}`}>{label}</p>
          <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${TINT[tint]}`}><Icon size={17} /></span>
        </div>
        <p className={`mt-2 text-xl sm:text-[28px] leading-tight font-bold tracking-tight tabular-nums ${INK}`}>{value}</p>
        {pct != null && (
          <div className="mt-3 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-indigo-600" style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
        )}
        <p className={`mt-2 text-xs ${MUTED}`}>{note}</p>
      </Card>
    </button>
  );
}

function Panel({ title, sub, action, onAction, className = '', children }) {
  return (
    <Card className={`flex flex-col ${className}`}>
      <div className={`flex items-center justify-between gap-3 px-5 py-4 border-b ${LINE}`}>
        <div>
          <h2 className={`text-[15px] font-semibold ${INK}`}>{title}</h2>
          {sub && <p className={`text-xs mt-0.5 ${MUTED}`}>{sub}</p>}
        </div>
        {action && (
          <button onClick={onAction} className="text-[13px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap">{action}</button>
        )}
      </div>
      <div className="p-5 flex-1">{children}</div>
    </Card>
  );
}

const Empty = ({ children }) => <p className={`py-6 text-center text-sm ${MUTED}`}>{children}</p>;

function FinanceChart({ data, colors, isDark }) {
  if (!data?.some(d => d.fees || d.expenses)) return <Empty>No fee payments or expenses in the last 6 months.</Empty>;
  const grid = isDark ? '#1e293b' : '#eef2f7';
  const axis = { fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' };
  return (
    <>
      <div className="flex gap-6 mb-4">
        {[['fees', 'Fees collected'], ['expenses', 'Expenses']].map(([key, label]) => (
          <div key={key}>
            <p className={`flex items-center gap-1.5 text-xs ${MUTED}`}>
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: colors[key] }} />{label}
            </p>
            <p className={`text-lg font-bold tabular-nums ${INK}`}>{PKR(data.reduce((a, d) => a + Number(d[key] || 0), 0))}</p>
          </div>
        ))}
      </div>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={grid} />
            <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
            <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={compact} />
            <Tooltip formatter={(v, n) => [PKR(v), n]}
              contentStyle={{ borderRadius: 8, fontSize: 12, border: `1px solid ${grid}`, background: isDark ? '#0f172a' : '#fff' }} />
            <Area type="monotone" dataKey="fees" name="Fees collected" stroke={colors.fees} strokeWidth={2} fill={colors.fees} fillOpacity={0.08} />
            <Area type="monotone" dataKey="expenses" name="Expenses" stroke={colors.expenses} strokeWidth={2} fill={colors.expenses} fillOpacity={0.06} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Fees collected and expenses by month</caption>
        <thead><tr><th>Month</th><th>Fees</th><th>Expenses</th></tr></thead>
        <tbody>{data.map(d => <tr key={d.month}><td>{d.label}</td><td>{PKR(d.fees)}</td><td>{PKR(d.expenses)}</td></tr>)}</tbody>
      </table>
    </>
  );
}

function Ring({ pct }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="relative w-36 h-36 mx-auto">
      <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="64" cy="64" r={r} fill="none" strokeWidth="12" className="stroke-slate-100 dark:stroke-slate-800" />
        {pct > 0 && <circle cx="64" cy="64" r={r} fill="none" strokeWidth="12" strokeLinecap="round"
          className="stroke-indigo-600" strokeDasharray={`${(Math.min(100, pct) / 100) * c} ${c}`} />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-2xl font-bold tabular-nums ${INK}`}>{pct == null ? '—' : `${pct}%`}</span>
        <span className={`text-xs ${MUTED}`}>collected</span>
      </div>
    </div>
  );
}

const SHORTCUTS = [
  { label: 'Admission',     icon: Plus,          to: '/admission/new', tint: 'blue' },
  { label: 'Attendance',    icon: ClipboardCheck, to: '/attendance',   tint: 'green' },
  { label: 'Collect fee',   icon: Banknote,      to: '/fees',          tint: 'amber' },
  { label: 'Announcement',  icon: Megaphone,     to: '/announcements', tint: 'violet' },
  { label: 'Exams',         icon: FileBarChart2, to: '/exams',         tint: 'blue' },
  { label: 'Timetable',     icon: CalendarDays,  to: '/timetable',     tint: 'green' },
];

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isDark } = useTheme();
  const { data, isLoading, isError, error } = useDashboard();
  const { data: live, isFetching, refetch } = useDashboardStats();

  useEffect(() => {
    if (isError) toast.error(classifyApiError(error, 'load dashboard'), { id: 'dashboard-load' });
  }, [isError, error]);

  if (isLoading) {
    return (
      <Layout>
        <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
          <Skeleton className="h-9 w-64" />
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-36" />)}
          </div>
          <Skeleton className="h-80 w-full" />
        </div>
      </Layout>
    );
  }

  const kpis   = live?.kpis        ?? data?.kpis;
  const counts = live?.counts      ?? data?.counts ?? {};
  const chart  = live?.chart       ?? data?.chart;
  const today  = live?.today_panel ?? data?.today_panel;
  const alerts = live?.alerts      ?? data?.alerts;

  const unmarked = today?.unmarked_classes ?? [];
  const students = data?.students ?? [];

  const weekend     = kpis?.attendance_is_weekend;
  const marked      = !weekend && kpis?.attendance_marked > 0;
  const invoiced    = Number(kpis?.fee_invoiced || 0);
  const collected   = Number(kpis?.fee_collected || 0);
  const outstanding = Math.max(0, invoiced - collected);
  const active      = counts.active_students ?? 0;
  const total       = counts.all_students ?? 0;

  const todo = [
    alerts?.fee_defaulters > 0 && { icon: Banknote, tint: 'red', title: 'Overdue fees', sub: 'Students past the due date', count: alerts.fee_defaulters, to: '/fees' },
    !weekend && unmarked.length > 0 && { icon: ClipboardCheck, tint: 'amber', title: 'Attendance not marked', sub: unmarked.slice(0, 3).map(c => c.name).join(', '), count: `${unmarked.length}${unmarked.length >= 8 ? '+' : ''}`, to: '/attendance' },
    kpis?.pending_salaries > 0 && { icon: DollarSign, tint: 'amber', title: 'Pending salaries', sub: 'Waiting for payment', count: kpis.pending_salaries, to: '/salary' },
    alerts?.chronic_absent > 0 && { icon: AlertTriangle, tint: 'amber', title: 'Frequent absentees', sub: '3 or more days this month', count: alerts.chronic_absent, to: '/risk' },
    today?.overdue_homework > 0 && { icon: BookOpen, tint: 'blue', title: 'Homework past due', sub: 'Assignments', count: today.overdue_homework, to: '/homework' },
    alerts?.overdue_books > 0 && { icon: Library, tint: 'blue', title: 'Library books overdue', sub: 'Not yet returned', count: alerts.overdue_books, to: '/library' },
  ].filter(Boolean);

  const upcoming = [
    ...(today?.upcoming_events ?? []).map(e => ({ key: `e${e.id}`, title: e.title, kind: 'Event', date: e.event_date, to: '/events' })),
    ...(data?.exams ?? []).filter(e => e.status !== 'completed').slice(0, 4).map(x => ({ key: `x${x.id}`, title: x.exam_name, kind: 'Exam', date: x.start_date, to: '/exams' })),
    ...(data?.online_classes ?? []).slice(0, 3).map(o => ({ key: `o${o.id}`, title: o.title, kind: 'Online class', date: o.scheduled_at, to: '/online-classes' })),
  ].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 5);

  const dateLine = new Date().toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <Layout>
      <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className={`text-2xl font-bold tracking-tight ${INK}`}>
              {greeting()}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
            </h1>
            <p className={`mt-1 text-sm ${MUTED}`}>{dateLine}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => refetch()} disabled={isFetching} aria-label="Refresh">
              <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
            </Button>
            <Button variant="secondary" icon={ClipboardCheck} onClick={() => navigate('/attendance')}>Mark attendance</Button>
            <Button icon={Plus} onClick={() => navigate('/admission/new')}>Add student</Button>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <Kpi icon={Users} tint="blue" label="Active students" value={active} onClick={() => navigate('/students')}
            pct={total ? (active / total) * 100 : 0} note={`${total} on record`} />
          <Kpi icon={UserCheck} tint="green" label="Attendance today" onClick={() => navigate('/attendance')}
            value={marked ? `${kpis.attendance_today_pct ?? 0}%` : '—'} pct={marked ? kpis.attendance_today_pct : 0}
            note={weekend ? 'Weekend' : marked ? `${kpis.attendance_present} of ${kpis.attendance_total} present` : 'Not marked yet'} />
          <Kpi icon={Wallet} tint="amber" label="Collected this month" value={PKR(collected)} onClick={() => navigate('/fees')}
            pct={kpis?.fee_collection_pct ?? 0} note={outstanding ? `${PKR(outstanding)} still due` : 'Nothing outstanding'} />
          <Kpi icon={GraduationCap} tint="violet" label="Teachers" value={counts.total_teachers ?? 0} onClick={() => navigate('/teachers')}
            note={`${counts.total_classes ?? 0} classes`} />
        </div>

        <div className="grid xl:grid-cols-3 gap-4">
          <Panel title="Fees and expenses" sub="Last 6 months" className="xl:col-span-2">
            <FinanceChart data={chart} colors={SERIES[isDark ? 'dark' : 'light']} isDark={isDark} />
          </Panel>

          <Panel title="Fee collection" sub="This month" action="Open fees" onAction={() => navigate('/fees')}>
            <Ring pct={kpis?.fee_collection_pct} />
            <dl className="mt-5">
              {[['Invoiced', invoiced], ['Collected', collected], ['Outstanding', outstanding]].map(([label, v]) => (
                <div key={label} className={`flex justify-between py-2.5 text-sm border-t ${LINE}`}>
                  <dt className={MUTED}>{label}</dt>
                  <dd className={`font-semibold tabular-nums ${INK}`}>{PKR(v)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>

        <div className="grid xl:grid-cols-3 gap-4">
          <Panel title="Needs attention" sub={todo.length ? `${todo.length} open item${todo.length > 1 ? 's' : ''}` : undefined} className="xl:col-span-2">
            {todo.length === 0 ? (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto text-emerald-500" size={28} />
                <p className={`mt-2 text-sm ${MUTED}`}>All clear. Nothing is waiting on you.</p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {todo.map(t => (
                  <button key={t.title} onClick={() => navigate(t.to)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <span className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${TINT[t.tint]}`}><t.icon size={18} /></span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm font-semibold ${INK}`}>{t.title}</span>
                      <span className={`block text-xs truncate ${MUTED}`}>{t.sub}</span>
                    </span>
                    <span className={`text-lg font-bold tabular-nums ${INK}`}>{t.count}</span>
                    <ChevronRight size={15} className="text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Quick actions">
            <div className="grid grid-cols-3 gap-3">
              {SHORTCUTS.map(s => (
                <button key={s.label} onClick={() => navigate(s.to)}
                  className="flex flex-col items-center gap-2 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
                  <span className={`w-10 h-10 rounded-lg flex items-center justify-center ${TINT[s.tint]}`}><s.icon size={18} /></span>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{s.label}</span>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <div className="grid xl:grid-cols-3 gap-4">
          <Panel title="Recent admissions" action="All students" onAction={() => navigate('/students')} className="xl:col-span-2">
            {students.length === 0 ? <Empty>No students enrolled yet.</Empty> : (
              <div className="overflow-x-auto -mx-5 -my-5">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/40">
                    <tr className={`text-left text-[11px] uppercase tracking-wider ${MUTED}`}>
                      <th className="px-5 py-2.5 font-semibold">Student</th>
                      <th className="px-3 py-2.5 font-semibold">Class</th>
                      <th className="px-3 py-2.5 font-semibold hidden sm:table-cell">Admitted</th>
                      <th className="px-5 py-2.5 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map(s => (
                      <tr key={s.id} onClick={() => navigate(`/admission/edit/${s.id}`)}
                        className={`border-t cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${LINE}`}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">{getInitials(s.full_name)}</span>
                            <span className={`font-semibold ${INK}`}>{s.full_name}</span>
                          </div>
                        </td>
                        <td className={`px-3 py-3 ${MUTED}`}>{[s.grade, s.section].filter(Boolean).join(' - ') || '—'}</td>
                        <td className={`px-3 py-3 hidden sm:table-cell ${MUTED}`}>{formatDate(s.admission_date)}</td>
                        <td className="px-5 py-3 text-right">
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold capitalize ${s.status === 'active' ? TINT.green : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{s.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Coming up" action="Calendar" onAction={() => navigate('/events')}>
            {upcoming.length === 0 ? <Empty>Nothing scheduled.</Empty> : (
              <div className="space-y-3">
                {upcoming.map(u => (
                  <button key={u.key} onClick={() => navigate(u.to)} className="w-full flex items-center gap-3 text-left">
                    <span className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center shrink-0 leading-none">
                      <span className={`text-sm font-bold ${INK}`}>{formatDate(u.date, { day: '2-digit' })}</span>
                      <span className={`text-[10px] uppercase mt-0.5 ${MUTED}`}>{formatDate(u.date, { month: 'short' })}</span>
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm font-semibold truncate ${INK}`}>{u.title}</span>
                      <span className={`block text-xs ${MUTED}`}>{u.kind}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>

      </div>
    </Layout>
  );
}
