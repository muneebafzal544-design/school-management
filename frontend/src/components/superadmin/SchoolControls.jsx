import { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  listFeatures, setSchoolFeatures, getSchoolActivity, listBlockedIps, blockIp, unblockIp,
} from '../../api/platform';

const rows = (r) => (Array.isArray(r.data) ? r.data : r.data?.data ?? []);
const fail = (err) => toast.error(err.response?.data?.message || 'Something went wrong');
const when = (d) => new Date(d).toLocaleString('en-PK', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' });
const BTN = 'px-3 py-1 rounded-lg text-xs font-semibold';

function Features({ school, onSaved }) {
  const [all, setAll]       = useState([]);
  const [off, setOff]       = useState(school.disabled_features || []);
  const [saving, setSaving] = useState(false);

  useEffect(() => { listFeatures().then(r => setAll(rows(r))).catch(fail); }, []);

  const toggle = (key) => setOff(o => (o.includes(key) ? o.filter(k => k !== key) : [...o, key]));

  const save = async () => {
    setSaving(true);
    try {
      await setSchoolFeatures(school.id, off);
      toast.success('Features updated');
      onSaved();
    } catch (err) { fail(err); }
    setSaving(false);
  };

  return (
    <div>
      <p className="text-xs text-slate-500 mb-3">Ticked modules are available to this school.</p>
      <div className="grid sm:grid-cols-2 gap-2">
        {all.map(f => (
          <label key={f.key} className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input type="checkbox" checked={!off.includes(f.key)} onChange={() => toggle(f.key)} />
            {f.label}
          </label>
        ))}
      </div>
      <button onClick={save} disabled={saving}
        className="mt-4 px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold disabled:opacity-50">
        {saving ? 'Saving…' : 'Save features'}
      </button>
    </div>
  );
}

function Activity({ school, onIpChange }) {
  const [list, setList] = useState(null);
  const load = useCallback(() => getSchoolActivity(school.id).then(r => setList(rows(r))).catch(fail), [school.id]);
  useEffect(() => { load(); }, [load]);

  const toggle = async (a) => {
    if (!a.blocked && !window.confirm(`Block ${a.ip}? Nobody on this network will be able to use the system.`)) return;
    try {
      await (a.blocked ? unblockIp(a.ip) : blockIp(a.ip, `${school.name}: ${a.username}`));
      toast.success(a.blocked ? 'IP unblocked' : 'IP blocked');
      load();
      onIpChange();
    } catch (err) { fail(err); }
  };

  if (!list) return <p className="text-sm text-slate-400">Loading…</p>;
  if (!list.length) return <p className="text-sm text-slate-400">No activity recorded yet. It appears when someone from this school uses the system.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-slate-700 dark:text-slate-300">
        <thead>
          <tr className="text-left text-slate-400 uppercase">
            <th className="py-2 pr-3">IP</th><th className="pr-3">User</th><th className="pr-3">Device</th><th className="pr-3">Last seen</th><th />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {list.map(a => (
            <tr key={`${a.ip}|${a.username}`}>
              <td className="py-2 pr-3 font-mono">{a.ip}</td>
              <td className="pr-3"><b>{a.username}</b><br /><span className="text-slate-400">{a.role}</span></td>
              <td className="pr-3 max-w-[160px] truncate" title={a.user_agent}>{a.user_agent}</td>
              <td className="pr-3 whitespace-nowrap">{when(a.last_seen)}</td>
              <td className="text-right">
                <button onClick={() => toggle(a)}
                  className={`${BTN} ${a.blocked ? 'bg-slate-100 text-slate-700' : 'bg-red-50 text-red-700'}`}>
                  {a.blocked ? 'Unblock' : 'Block'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SchoolControls({ school, onClose, onSaved, onIpChange }) {
  const [tab, setTab] = useState('features');
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="font-bold text-slate-800 dark:text-white">{school.name}</h2>
            <p className="text-xs text-slate-400">Code {school.school_code}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="flex gap-2 px-5 pt-3">
          {[['features', 'Features'], ['activity', 'Users & IPs']].map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`${BTN} ${tab === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="p-5 overflow-y-auto">
          {tab === 'features'
            ? <Features school={school} onSaved={onSaved} />
            : <Activity school={school} onIpChange={onIpChange} />}
        </div>
      </div>
    </div>
  );
}

export function BlockedIps({ version }) {
  const [list, setList] = useState([]);
  const [ip, setIp]     = useState('');
  const load = useCallback(() => listBlockedIps().then(r => setList(rows(r))).catch(fail), []);
  useEffect(() => { load(); }, [load, version]);

  const add = async (e) => {
    e.preventDefault();
    try { await blockIp(ip.trim()); setIp(''); toast.success('IP blocked'); load(); } catch (err) { fail(err); }
  };
  const remove = async (addr) => {
    try { await unblockIp(addr); toast.success('IP unblocked'); load(); } catch (err) { fail(err); }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
      <h2 className="text-sm font-bold text-slate-800 dark:text-white mb-3">Blocked IP addresses</h2>
      <form onSubmit={add} className="flex gap-2 mb-3">
        <input value={ip} onChange={e => setIp(e.target.value)} placeholder="e.g. 203.0.113.25"
          className="flex-1 max-w-xs border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-white" />
        <button disabled={!ip.trim()} className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold disabled:opacity-40">Block</button>
      </form>
      {list.length === 0 ? <p className="text-xs text-slate-400">Nothing is blocked.</p> : list.map(b => (
        <div key={b.ip} className="flex items-center gap-3 py-1.5 text-sm text-slate-700 dark:text-slate-300">
          <code className="font-semibold">{b.ip}</code>
          <span className="flex-1 text-xs text-slate-400">{b.reason}</span>
          <button onClick={() => remove(b.ip)} className={`${BTN} bg-slate-100 text-slate-700`}>Unblock</button>
        </div>
      ))}
    </div>
  );
}
