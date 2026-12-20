import { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Spinner';
import { getMyAnnouncements } from '../api/announcements';

const PRIORITY_BADGE = {
  urgent: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  high:   'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
};

const fmtDate = (d) => new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });

/** Announcements as students and parents see them: read only. */
export default function NoticesPage() {
  const [items, setItems] = useState(null);

  useEffect(() => {
    getMyAnnouncements()
      .then(r => setItems(Array.isArray(r.data) ? r.data : []))
      .catch(() => { toast.error('Failed to load announcements'); setItems([]); });
  }, []);

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-3xl">
        <PageHeader icon={Megaphone} title="Announcements" subtitle="Notices from your school" />
        {items === null ? <PageLoader /> : items.length === 0 ? (
          <EmptyState icon={Megaphone} title="No announcements" description="New notices from your school will appear here." />
        ) : items.map(a => (
          <article key={a.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold text-slate-900 dark:text-white">{a.title}</h2>
              {PRIORITY_BADGE[a.priority] && (
                <span className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${PRIORITY_BADGE[a.priority]}`}>
                  {a.priority}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">{a.message}</p>
            <p className="mt-3 text-xs text-slate-400">
              {fmtDate(a.created_at)}
              {a.class_name && ` · ${a.class_name} ${a.class_section || ''}`}
            </p>
          </article>
        ))}
      </div>
    </Layout>
  );
}
