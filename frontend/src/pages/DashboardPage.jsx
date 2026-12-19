import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, ClipboardCheck, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Skeleton } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useDashboard, useDashboardStats } from '../hooks/useDashboard';
import { formatDate, classifyApiError } from '../utils';

const PKR = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
const shortDate = (d) => formatDate(d, { day: '2-digit', month: 'short' });

const TONE = {
  good:    'text-indigo-600 dark:text-indigo-400',
  warn:    'text-amber-700 dark:text-amber-400',
  bad:     'text-red-700 dark:text-red-400',
  neutral: 'text-slate-500 dark:text-slate-400',
};
const DOT = { good: 'bg-indigo-600', warn: 'bg-amber-600', bad: 'bg-red-700' };
const DIVIDER = 'border-t border-slate-100 dark:border-slate-800';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function Stat({ label, value, note, tone = 'neutral' }) {
  return (
    <Card className="p-5">
      <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1.5 text-xl sm:text-[28px] leading-tight font-bold tabular-nums text-slate-900 dark:text-white">{value}</p>
      <p className={`mt-1 text-[13px] ${TONE[tone]}`}>{note}</p>
    </Card>
  );
}

function Section({ title, action, onAction, className = '', children }) {
  return (
    <Card className={`p-5 ${className}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">{title}</h2>
        {action && (
          <button onClick={onAction} className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            {action}
          </button>
        )}
      </div>
      {children}
    </Card>
  );
}

const Empty = ({ children }) => (
  <p className={`py-4 text-sm text-slate-500 dark:text-slate-400 ${DIVIDER}`}>{children}</p>
);

function MonthlyChart({ data }) {
  if (!data?.some(d => d.fees || d.expenses)) return <Empty>No fee payments or expenses in the last 6 months.</Empty>;
  const max = Math.max(...data.flatMap(d => [d.fees, d.expenses]), 1);
  return (
    <>
      <div className="flex items-end gap-3 h-40">
        {data.map(d => (
          <div key={d.month} className="flex-1 h-full flex flex-col items-center gap-1"
            title={`${d.label}: fees ${PKR(d.fees)}, expenses ${PKR(d.expenses)}`}>
            <div className="flex-1 w-full flex items-end justify-center gap-1">
              <div className="w-5/12 max-w-6 rounded-t bg-indigo-600" style={{ height: `${(d.fees / max) * 100}%` }} />
              <div className="w-5/12 max-w-6 rounded-t bg-amber-500" style={{ height: `${(d.expenses / max) * 100}%` }} />
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">{d.label}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-center gap-5 mt-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />Fees collected</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />Expenses</span>
      </div>
    </>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data, isLoading, isError, error } = useDashboard();
  const { data: live, isFetching, refetch } = useDashboardStats();

  useEffect(() => {
    if (isError) toast.error(classifyApiError(error, 'load dashboard'), { id: 'dashboard-load' });
  }, [isError, error]);

  if (isLoading) {
    return (
      <Layout>
        <div className="p-4 sm:p-8 space-y-5">
          <Skeleton className="h-9 w-64" />
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-28" />)}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      </Layout>
    );
  }

  const kpis    = live?.kpis        ?? data?.kpis;
  const counts  = live?.counts      ?? data?.counts ?? {};
  const chart   = live?.chart       ?? data?.chart;
  const today   = live?.today_panel ?? data?.today_panel;
  const alerts  = live?.alerts      ?? data?.alerts;

  const unmarked = today?.unmarked_classes ?? [];
  const events   = today?.upcoming_events ?? [];
  const students = data?.students ?? [];
  const exams    = (data?.exams ?? []).filter(e => e.status !== 'completed').slice(0, 4);
  const online   = (data?.online_classes ?? []).slice(0, 3);

  const weekend     = kpis?.attendance_is_weekend;
  const invoiced    = Number(kpis?.fee_invoiced || 0);
  const collected   = Number(kpis?.fee_collected || 0);
  const outstanding = Math.max(0, invoiced - collected);
  const feePct      = Math.min(100, kpis?.fee_collection_pct ?? 0);

  const todo = [
    alerts?.fee_defaulters > 0 && { tone: 'bad', title: `${alerts.fee_defaulters} students have overdue fees`, action: 'Open fees', to: '/fees' },
    !weekend && unmarked.length > 0 && { tone: 'warn', title: `Attendance not marked for ${unmarked.length}${unmarked.length >= 8 ? '+' : ''} classes`, sub: unmarked.slice(0, 3).map(c => c.name).join(', '), action: 'Mark now', to: '/attendance' },
    kpis?.pending_salaries > 0 && { tone: 'warn', title: `${kpis.pending_salaries} salaries are pending`, action: 'Open payroll', to: '/salary' },
    alerts?.chronic_absent > 0 && { tone: 'warn', title: `${alerts.chronic_absent} students absent 3 or more days this month`, action: 'Review', to: '/risk' },
    today?.overdue_homework > 0 && { tone: 'good', title: `${today.overdue_homework} homework assignments past due`, action: 'View', to: '/homework' },
    alerts?.overdue_books > 0 && { tone: 'good', title: `${alerts.overdue_books} library books overdue`, action: 'Open library', to: '/library' },
  ].filter(Boolean);

  const dateLine = new Date().toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Layout>
      <div className="p-4 sm:p-8 space-y-5">

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-slate-900 dark:text-white">
              {greeting()}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {dateLine}. {todo.length ? `${todo.length} thing${todo.length > 1 ? 's' : ''} need your attention.` : 'Nothing is waiting on you.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => refetch()} disabled={isFetching} aria-label="Refresh">
              <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
            </Button>
            <Button variant="secondary" icon={ClipboardCheck} onClick={() => navigate('/attendance')}>Mark attendance</Button>
            <Button icon={Plus} onClick={() => navigate('/admission/new')}>Add student</Button>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <Stat label="Students present"
            value={weekend ? '—' : `${kpis?.attendance_present ?? 0} of ${kpis?.attendance_total ?? 0}`}
            note={weekend ? 'Weekend' : kpis?.attendance_marked ? `${kpis.attendance_today_pct ?? 0}% today` : 'Not marked yet'}
            tone={weekend || !kpis?.attendance_marked ? 'neutral' : kpis.attendance_today_pct >= 75 ? 'good' : 'bad'} />
          <Stat label="Active students" value={counts.active_students ?? 0} note={`${counts.all_students ?? 0} total on record`} />
          <Stat label="Collected this month" value={PKR(collected)}
            note={outstanding ? `${PKR(outstanding)} still due` : 'Nothing outstanding'} tone={outstanding ? 'bad' : 'good'} />
          <Stat label="Teachers" value={counts.total_teachers ?? 0} note={`${counts.total_classes ?? 0} classes`} />
        </div>

        <div className="grid lg:grid-cols-5 gap-4">
          <Section title="Needs your attention" className="lg:col-span-3">
            {todo.length === 0 ? <Empty>All clear for now.</Empty> : todo.map(t => (
              <div key={t.title} className={`flex flex-wrap items-center gap-3 py-3 ${DIVIDER}`}>
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${DOT[t.tone]}`} />
                <div className="flex-1 min-w-48">
                  <p className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">{t.title}</p>
                  {t.sub && <p className="text-[13px] text-slate-500 dark:text-slate-400">{t.sub}</p>}
                </div>
                <Button variant="secondary" size="sm" onClick={() => navigate(t.to)}>{t.action}</Button>
              </div>
            ))}
          </Section>

          <Section title="Fees this month" className="lg:col-span-2" action="Open fees" onAction={() => navigate('/fees')}>
            <p className="text-[32px] font-bold tabular-nums text-slate-900 dark:text-white">
              {kpis?.fee_collection_pct != null ? `${kpis.fee_collection_pct}%` : '—'}
              <span className="ml-2 text-sm font-medium text-slate-500">collected</span>
            </p>
            <div className="h-3 my-3 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800">
              <div className="h-full bg-indigo-600" style={{ width: `${feePct}%` }} />
            </div>
            {[['Invoiced', invoiced], ['Collected', collected], ['Outstanding', outstanding]].map(([label, v]) => (
              <div key={label} className={`flex justify-between py-2 text-sm text-slate-700 dark:text-slate-300 ${DIVIDER}`}>
                <span>{label}</span><strong className="tabular-nums">{PKR(v)}</strong>
              </div>
            ))}
          </Section>
        </div>

        <div className="grid lg:grid-cols-5 gap-4">
          <Section title="Fees and expenses" className="lg:col-span-3">
            <MonthlyChart data={chart} />
          </Section>

          <Section title="Coming up" className="lg:col-span-2" action="Events" onAction={() => navigate('/events')}>
            {!events.length && !exams.length && !online.length && <Empty>Nothing scheduled.</Empty>}
            {[
              ...events.map(e => ({ key: `e${e.id}`, title: e.title, kind: 'Event', date: e.event_date, to: '/events' })),
              ...exams.map(x => ({ key: `x${x.id}`, title: x.exam_name, kind: 'Exam', date: x.start_date, to: '/exams' })),
              ...online.map(o => ({ key: `o${o.id}`, title: o.title, kind: 'Online class', date: o.scheduled_at, to: '/online-classes' })),
            ].map(item => (
              <button key={item.key} onClick={() => navigate(item.to)}
                className={`w-full flex items-center gap-3 py-2.5 text-left ${DIVIDER}`}>
                <span className="flex-1 min-w-0 truncate text-sm font-medium text-slate-800 dark:text-slate-200">{item.title}</span>
                <span className="text-xs text-slate-500">{item.kind}{item.date ? ` · ${shortDate(item.date)}` : ''}</span>
              </button>
            ))}
          </Section>
        </div>

        <Section title="Recent admissions" action="All students" onAction={() => navigate('/students')}>
          {students.length === 0 ? <Empty>No students enrolled yet.</Empty> : students.map(s => (
            <button key={s.id} onClick={() => navigate(`/admission/edit/${s.id}`)}
              className={`w-full flex items-center gap-3 py-2.5 text-left ${DIVIDER}`}>
              <span className="flex-1 min-w-0 truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{s.full_name}</span>
              <span className="text-[13px] text-slate-500">{[s.grade, s.section].filter(Boolean).join(' - ') || '—'}</span>
              <span className="hidden sm:block w-28 text-right text-[13px] text-slate-500">{formatDate(s.admission_date)}</span>
            </button>
          ))}
        </Section>

      </div>
    </Layout>
  );
}
