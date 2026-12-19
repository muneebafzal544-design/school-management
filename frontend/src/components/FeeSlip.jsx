// Standard school fee challan: Bank / School / Student copies side by side on
// one landscape A4 page. Black and white so it prints and photocopies cleanly.

export const SLIP_COPIES = ['Bank Copy', 'School Copy', 'Student Copy'];

const MIN_ROWS = 8; // pad the fee table so every slip has the same shape

const num = (v) => parseFloat(v || 0) || 0;
const money = (v) => num(v).toLocaleString('en-PK', { maximumFractionDigits: 2 });

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const fmtMonth = (m) => {
  if (!/^\d{4}-\d{2}/.test(m || '')) return m || '—';
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function words(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} Hundred ${words(n % 100)}`.trim();
  if (n < 100000) return `${words(Math.floor(n / 1000))} Thousand ${words(n % 1000)}`.trim();
  if (n < 10000000) return `${words(Math.floor(n / 100000))} Lakh ${words(n % 100000)}`.trim();
  return `${words(Math.floor(n / 10000000))} Crore ${words(n % 10000000)}`.trim();
}

const amountInWords = (v) => {
  const n = Math.round(num(v));
  return n > 0 ? `${words(n)} Rupees Only` : 'Zero';
};

const sameLabel = (_key, fallback) => fallback;

function Slip({ inv, items, settings, copy, lateFine, T }) {
  const net = num(inv.net_amount);
  const paid = num(inv.paid_amount);
  const payable = Math.max(0, num(inv.balance));
  const isPaid = inv.status === 'paid';
  const late = num(lateFine);
  const rows = (items || []).filter((it) => !it.is_waived);
  const blanks = Math.max(0, MIN_ROWS - rows.length);
  const className = inv.class_name || inv.grade || '—';
  const section = inv.section && !String(className).includes(inv.section) ? ` - ${inv.section}` : '';

  return (
    <div className="fs-slip">
      <div className="fs-copy">{copy}</div>

      <div className="fs-head">
        {settings.school_logo && <img src={settings.school_logo} alt="" className="fs-logo" />}
        <div className="fs-school">
          <div className="fs-name">{settings.school_name || 'School'}</div>
          {settings.school_address && <div>{settings.school_address}</div>}
          {settings.school_phone && <div>Ph: {settings.school_phone}</div>}
        </div>
      </div>

      <div className="fs-title">{T('feeChallan', 'FEE CHALLAN')}</div>

      {settings.bank_name && (
        <div className="fs-bank">
          <b>{settings.bank_name}{settings.bank_branch ? `, ${settings.bank_branch}` : ''}</b>
          {settings.bank_account_title && <div>A/C Title: {settings.bank_account_title}</div>}
          {settings.bank_account_no && <div>A/C No: <b>{settings.bank_account_no}</b></div>}
          {settings.bank_iban && <div>IBAN: {settings.bank_iban}</div>}
        </div>
      )}

      <table className="fs-table">
        <tbody>
          <tr>
            <th>{T('challanNo', 'Challan No.')}</th>
            <td colSpan="3"><b>{(inv.invoice_no || String(inv.id)).replace('INV-', 'CHN-')}</b></td>
          </tr>
          <tr>
            <th>{T('issueDate', 'Issue Date')}</th><td>{fmtDate(inv.issued_at || inv.created_at)}</td>
            <th>{T('dueDate', 'Due Date')}</th><td><b>{fmtDate(inv.due_date)}</b></td>
          </tr>
          <tr><th>{T('studentName', 'Student Name')}</th><td colSpan="3"><b>{inv.student_name}</b></td></tr>
          <tr><th>{T('fatherName', 'Father Name')}</th><td colSpan="3">{inv.father_name || '—'}</td></tr>
          <tr>
            <th>{T('class', 'Class')}</th><td>{className}{section}</td>
            <th>{T('rollNumber', 'Roll No.')}</th><td>{inv.roll_number || '—'}</td>
          </tr>
          <tr>
            <th>{T('monthlyFee', 'Fee Month')}</th><td>{fmtMonth(inv.billing_month)}</td>
            <th>{T('academicYear', 'Session')}</th><td>{inv.academic_year || '—'}</td>
          </tr>
        </tbody>
      </table>

      <table className="fs-table fs-fees">
        <thead>
          <tr>
            <th className="fs-sr">Sr.</th>
            <th>{T('description', 'Particulars')}</th>
            <th className="fs-amt">{T('amount', 'Amount (Rs.)')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((it, i) => (
            <tr key={i}>
              <td className="fs-sr">{i + 1}</td>
              <td>{it.head_name || it.description}</td>
              <td className="fs-amt">{money(it.amount)}</td>
            </tr>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <tr key={`blank-${i}`}><td>&nbsp;</td><td /><td /></tr>
          ))}
          {num(inv.discount_amount) > 0 && (
            <tr><td /><td>{T('discount', 'Less: Concession')}</td><td className="fs-amt">- {money(inv.discount_amount)}</td></tr>
          )}
          {num(inv.fine_amount) > 0 && (
            <tr><td /><td>{T('lateFine', 'Fine')}</td><td className="fs-amt">{money(inv.fine_amount)}</td></tr>
          )}
          {paid > 0 && (
            <>
              <tr><td /><td>{T('totalAmount', 'Total')}</td><td className="fs-amt">{money(net)}</td></tr>
              <tr><td /><td>{T('amountPaid', 'Less: Already Paid')}</td><td className="fs-amt">- {money(paid)}</td></tr>
            </>
          )}
          <tr className="fs-total">
            <td colSpan="2">Payable within Due Date</td>
            <td className="fs-amt">{money(payable)}</td>
          </tr>
          {!isPaid && (
            <>
              <tr><td colSpan="2">Late Fine (after due date)</td><td className="fs-amt">{late > 0 ? money(late) : ''}</td></tr>
              <tr className="fs-total">
                <td colSpan="2">Payable after Due Date</td>
                <td className="fs-amt">{late > 0 ? money(payable + late) : ''}</td>
              </tr>
            </>
          )}
        </tbody>
      </table>

      <div className="fs-words"><b>In words:</b> {amountInWords(payable)}</div>
      {isPaid && <div className="fs-paid">PAID</div>}

      <ol className="fs-notes">
        <li>Please pay the fee on or before the due date.</li>
        <li>Late fine will be charged after the due date.</li>
        <li>Keep the student copy as proof of payment.</li>
      </ol>

      <div className="fs-signs">
        <span>Depositor</span>
        <span>Cashier</span>
        <span>{copy === 'Bank Copy' ? 'Bank Stamp' : 'School Stamp'}</span>
      </div>
    </div>
  );
}

export default function FeeSlipPage({ inv, items, settings, copies = [0, 1, 2], lateFine, T = sameLabel }) {
  return (
    <div className="fs-page">
      {copies.map((c) => (
        <Slip key={c} inv={inv} items={items} settings={settings} copy={SLIP_COPIES[c]} lateFine={lateFine} T={T} />
      ))}
    </div>
  );
}

export const FEE_SLIP_STYLES = `
  .fs-page { display: flex; justify-content: center; width: 285mm; margin: 0 auto 16px; padding: 4mm 0;
    background: #fff; color: #000; box-shadow: 0 2px 16px rgba(0,0,0,.12); }
  .fs-slip { box-sizing: border-box; width: 95mm; padding: 0 3mm; display: flex; flex-direction: column;
    font-family: Arial, Helvetica, sans-serif; font-size: 10px; line-height: 1.35; }
  .fs-slip + .fs-slip { border-left: 1px dashed #000; }
  .fs-copy { align-self: flex-end; border: 1px solid #000; padding: 1px 8px; font-size: 9px; font-weight: 700; text-transform: uppercase; }
  .fs-head { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 3px 0; text-align: center; font-size: 9px; }
  .fs-logo { width: 38px; height: 38px; object-fit: contain; }
  .fs-name { font-size: 14px; font-weight: 800; text-transform: uppercase; line-height: 1.2; }
  .fs-title { border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; text-align: center; font-weight: 800; font-size: 11px; letter-spacing: 1px; padding: 2px 0; }
  .fs-bank { text-align: center; font-size: 9px; margin: 3px 0; }
  .fs-table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  .fs-table th, .fs-table td { border: 1px solid #000; padding: 2px 4px; text-align: left; vertical-align: top; font-size: 9.5px; }
  .fs-table th { font-weight: 600; white-space: nowrap; background: #eee; }
  .fs-table .fs-sr { width: 22px; text-align: center; }
  .fs-table .fs-amt { width: 68px; text-align: right; }
  .fs-total td { font-weight: 800; background: #eee; }
  .fs-words { margin-top: 4px; font-size: 9px; }
  .fs-paid { align-self: center; border: 2px solid #000; padding: 0 14px; margin-top: 4px; font-size: 14px; font-weight: 800; letter-spacing: 3px; transform: rotate(-6deg); }
  .fs-notes { margin: 5px 0 0; padding-left: 14px; font-size: 8px; list-style: decimal; }
  .fs-signs { display: flex; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 22px; font-size: 8.5px; }
  .fs-signs span { flex: 1; border-top: 1px solid #000; text-align: center; padding-top: 2px; }

  @media print {
    @page { size: A4 landscape; margin: 6mm; }
    body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: none !important; }
    .fs-wrap { padding: 0 !important; background: #fff !important; min-height: 0 !important; overflow: visible !important; }
    .fs-page { box-shadow: none; margin: 0 auto; padding: 0; break-inside: avoid; break-after: page; }
    .fs-page:last-of-type { break-after: auto; }
  }
`;
