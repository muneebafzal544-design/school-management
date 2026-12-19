import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getBulkPrintData } from '../api/fees';
import { getSettings } from '../api/settings';
import FeeSlipPage, { FEE_SLIP_STYLES } from '../components/FeeSlip';

export default function FeeBulkPrintPage() {
  const [params]   = useSearchParams();
  const [invoices, setInvoices] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [settings, setSettings] = useState({});
  const lateFine = localStorage.getItem('feeSlipLateFine') || '';

  useEffect(() => {
    const p = {};
    ['billing_month', 'class_id', 'status', 'invoice_type', 'ids'].forEach(k => {
      if (params.get(k)) p[k] = params.get(k);
    });
    Promise.all([getBulkPrintData(p), getSettings()])
      .then(([r, st]) => {
        setSettings(st.data?.data ?? st.data ?? {});
        const data = r.data?.data ?? r.data;
        setInvoices(Array.isArray(data) ? data : []);
      })
      .catch(() => setError('Failed to load invoices. Please close this tab and try again.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!loading && invoices.length > 0) {
      const t = setTimeout(() => window.print(), 600);
      return () => clearTimeout(t);
    }
  }, [loading, invoices]);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', fontFamily: 'Arial, sans-serif', fontSize: 14 }}>
      Loading {params.get('billing_month') ? `invoices for ${params.get('billing_month')}` : 'invoices'}…
    </div>
  );

  if (error) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', color: '#dc2626', fontFamily: 'Arial, sans-serif', fontSize: 14 }}>
      {error}
    </div>
  );

  if (invoices.length === 0) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', fontFamily: 'Arial, sans-serif', fontSize: 14, color: '#64748b' }}>
      No invoices found for the selected filters.
    </div>
  );

  const month     = params.get('billing_month') || '';
  const className = params.get('class_name')    || '';

  return (
    <div className="fs-wrap" style={{ minHeight: '100vh', background: '#e2e8f0', overflowX: 'auto' }}>
      <style>{FEE_SLIP_STYLES}</style>

      {/* Print button — hidden when actually printing */}
      <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 20px', marginBottom: 16, background: '#1e293b', color: '#e2e8f0', fontSize: 13 }}>
        <div style={{ flex: 1 }}>
          <strong>{invoices.length}</strong> fee slip{invoices.length !== 1 ? 's' : ''}
          {month     ? ` · Month: ${month}`   : ''}
          {className ? ` · Class: ${className}` : ''}
        </div>
        <button onClick={() => window.print()} style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, padding: '7px 18px', fontWeight: 600, cursor: 'pointer' }}>
          Print All
        </button>
        <button onClick={() => window.close()} style={{ background: '#475569', color: '#fff', border: 'none', borderRadius: 8, padding: '7px 14px', cursor: 'pointer' }}>
          Close
        </button>
      </div>

      {invoices.map(inv => (
        <FeeSlipPage key={inv.id} inv={inv} items={inv.items} settings={settings} lateFine={lateFine} />
      ))}
    </div>
  );
}
