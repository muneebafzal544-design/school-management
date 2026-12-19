import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Printer, ArrowLeft, AlertCircle, Languages } from 'lucide-react';
import { getChallanPrint } from '../api/fees';
import { useLabels } from '../utils/urduLabels';
import FeeSlipPage, { FEE_SLIP_STYLES } from '../components/FeeSlip';

const URDU_FONT_LINK   = 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;700&display=swap';
const URDU_FONT_FAMILY = "'Noto Nastaliq Urdu', Arial, serif";

const challanNo = (invoiceNo) => (invoiceNo ? invoiceNo.replace('INV-', 'CHN-') : '—');

// ── Main Page ─────────────────────────────────────────────────
const COPY_OPTIONS = [
  { id: '3', label: '3 Copies', copies: [0, 1, 2] },
  { id: '2', label: '2 Copies', copies: [1, 2] },   // School + Parent
  { id: '1', label: '1 Copy',   copies: [1] },       // School only
];

export default function FeeChallanPrint() {
  const { id }     = useParams();
  const navigate   = useNavigate();
  const [searchParams]        = useSearchParams();
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [copies, setCopies]   = useState(searchParams.get('copies') || '3');
  const [isUrdu, setIsUrdu]   = useState(false);
  const T = useLabels(isUrdu);
  const [lateFine, setLateFine] = useState(() => localStorage.getItem('feeSlipLateFine') || '');
  const changeLateFine = (v) => { setLateFine(v); localStorage.setItem('feeSlipLateFine', v); };

  useEffect(() => {
    if (!isUrdu) return;
    if (document.getElementById('urdu-font-link')) return;
    const link = document.createElement('link');
    link.id   = 'urdu-font-link';
    link.rel  = 'stylesheet';
    link.href = URDU_FONT_LINK;
    document.head.appendChild(link);
  }, [isUrdu]);

  useEffect(() => {
    getChallanPrint(id)
      .then(r => setData(r.data?.data ?? r.data))
      .catch(err => setError(err.response?.data?.message || 'Failed to load challan'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
      <div style={{ width: '36px', height: '36px', borderRadius: '50%', border: '4px solid #2563eb', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (error) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
      <div style={{ textAlign: 'center', color: '#dc2626' }}>
        <AlertCircle size={40} style={{ margin: '0 auto 8px' }} />
        <p style={{ fontWeight: '600' }}>{error}</p>
      </div>
    </div>
  );

  const { invoice: inv, items, settings } = data;

  const pageStyle = isUrdu ? { direction: 'rtl', fontFamily: URDU_FONT_FAMILY } : {};

  return (
    <div className="fs-wrap" style={{ minHeight: '100vh', background: '#e2e8f0', padding: '24px 16px', overflowX: 'auto', ...pageStyle }}>
      <style>{FEE_SLIP_STYLES}</style>

      {/* Toolbar */}
      <div
        className="no-print"
        style={{
          maxWidth: '1077px',
          margin: '0 auto 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          background: 'white',
          borderRadius: '12px',
          padding: '12px 16px',
          boxShadow: '0 1px 6px rgba(0,0,0,0.08)',
        }}
      >
        <button
          onClick={() => navigate(-1)}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: '1px solid #e2e8f0', background: 'white', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#475569' }}
        >
          <ArrowLeft size={15} /> {T('back', 'Back')}
        </button>
        <div style={{ flex: 1 }}>
          <span style={{ fontWeight: '700', fontSize: '14px', color: '#1e293b' }}>{T('feeChallan', 'Fee Challan')}</span>
          <span style={{ marginLeft: '8px', fontSize: '12px', color: '#64748b' }}>
            {challanNo(inv.invoice_no)} — {inv.student_name}
          </span>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#64748b' }}>
          Late fine (Rs.)
          <input type="number" min="0" value={lateFine} onChange={e => changeLateFine(e.target.value)}
            style={{ width: '80px', padding: '5px 8px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
        </label>
        {/* Copies selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: '#f1f5f9', borderRadius: '8px', padding: '3px' }}>
          <span style={{ fontSize: '11px', color: '#64748b', padding: '0 4px' }}>Copies:</span>
          {COPY_OPTIONS.map(opt => (
            <button key={opt.id} onClick={() => setCopies(opt.id)}
              style={{
                padding: '4px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                fontSize: '11px', fontWeight: '600',
                background: copies === opt.id ? '#2563eb' : 'transparent',
                color: copies === opt.id ? 'white' : '#475569',
              }}>
              {opt.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setIsUrdu(v => !v)}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: '1px solid #e2e8f0', background: isUrdu ? '#1d4ed8' : 'white', color: isUrdu ? 'white' : '#475569', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}
        >
          <Languages size={15} /> {isUrdu ? 'English' : 'اردو'}
        </button>
        <button
          onClick={() => window.print()}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 16px', borderRadius: '8px', background: '#2563eb', color: 'white', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}
        >
          <Printer size={15} /> {T('print', 'Print Challan')}
        </button>
      </div>

      <FeeSlipPage inv={inv} items={items} settings={settings} lateFine={lateFine} T={T}
        copies={COPY_OPTIONS.find(o => o.id === copies)?.copies} />
    </div>
  );
}
