import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Clock, MapPin } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import { PageLoader } from '../components/ui/Spinner';
import { INPUT_CLS, SELECT_CLS } from '../components/ui/Input';
import { getMyChildren } from '../api/parentFeed';
import { getParentSlots, bookAsParent, cancelAsParent } from '../api/meetings';

const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = (t) => String(t || '').slice(0, 5);

export default function ParentMeetingsPage() {
  const [children, setChildren] = useState(null);
  const [childId, setChildId] = useState('');
  const [slots, setSlots] = useState(null);
  const [notes, setNotes] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    getMyChildren()
      .then(r => {
        const kids = Array.isArray(r.data) ? r.data : [];
        setChildren(kids);
        if (kids.length) setChildId(String(kids[0].id));
      })
      .catch(() => { toast.error('Failed to load your children'); setChildren([]); });
  }, []);

  const load = useCallback(() => {
    if (!childId) return;
    getParentSlots(childId)
      .then(r => setSlots(Array.isArray(r.data) ? r.data : []))
      .catch(() => { toast.error('Failed to load meeting times'); setSlots([]); });
  }, [childId]);

  useEffect(() => { setSlots(null); load(); }, [load]);

  const run = async (id, action, message) => {
    setBusyId(id);
    try {
      await action();
      toast.success(message);
      setNotes('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Something went wrong');
    } finally {
      setBusyId(null);
      load();
    }
  };

  const mine = (slots || []).filter(s => s.booking_id);
  const open = (slots || []).filter(s => !s.is_booked);

  const row = (slot, action) => (
    <div key={slot.id} className="flex items-center justify-between gap-3 flex-wrap px-4 py-3">
      <div>
        <p className="text-sm font-semibold text-slate-800 dark:text-white">{slot.teacher_name}</p>
        <p className="text-xs text-slate-500 flex items-center gap-3 mt-0.5 flex-wrap">
          <span className="flex items-center gap-1"><Clock size={12} /> {fmtDate(slot.slot_date)}, {fmtTime(slot.start_time)} – {fmtTime(slot.end_time)}</span>
          {slot.location && <span className="flex items-center gap-1"><MapPin size={12} /> {slot.location}</span>}
        </p>
      </div>
      {action}
    </div>
  );

  const card = 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800';

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-3xl">
        <PageHeader icon={CalendarCheck} title="Parent-Teacher Meetings" subtitle="Book a time with your child's teachers" />

        {children === null ? <PageLoader /> : children.length === 0 ? (
          <EmptyState icon={CalendarCheck} title="No child linked" description="Ask the school office to link your child to this account." />
        ) : (
          <>
            {children.length > 1 && (
              <select className={SELECT_CLS} value={childId} onChange={e => setChildId(e.target.value)} aria-label="Child">
                {children.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            )}

            {slots === null ? <PageLoader /> : (
              <>
                {mine.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Your meetings</h2>
                    <div className={card}>
                      {mine.map(s => row(s, (
                        <Button size="sm" variant="secondary" disabled={busyId !== null}
                          onClick={() => run(s.id, () => cancelAsParent(s.booking_id), 'Booking cancelled')}>
                          Cancel
                        </Button>
                      )))}
                    </div>
                  </section>
                )}

                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Available times</h2>
                  {open.length === 0 ? (
                    <EmptyState size="sm" icon={Clock} title="No free times right now" description="The school has not opened any meeting times yet." />
                  ) : (
                    <>
                      <input className={INPUT_CLS} value={notes} maxLength={500} onChange={e => setNotes(e.target.value)}
                        placeholder="What would you like to discuss? (optional)" />
                      <div className={card}>
                        {open.map(s => row(s, (
                          <Button size="sm" disabled={busyId !== null}
                            onClick={() => run(s.id, () => bookAsParent(s.id, { student_id: Number(childId), notes }), 'Meeting booked')}>
                            Book
                          </Button>
                        )))}
                      </div>
                    </>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
