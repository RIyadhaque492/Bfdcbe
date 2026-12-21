'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { call, money, today } from '@/lib/client';
import { useApi, useMeta, Page, Card, Err, Loading, Table, Pager, Select, Input, Field, Badge, statusTone, useToast, DocHeader } from '@/components/ui';
import LinesEditor, { sumLines } from '@/components/LinesEditor';

const blank = () => [{ name: '', amount: '' }];

// ---------------------------------------------------------------- create / edit
export function VoucherForm({ id }) {
  const router = useRouter();
  const { meta } = useMeta();
  const [f, setF] = useState({ voucher_type: 'Receipt Voucher', voucher_no: '', voucher_date: today(), pay_method: 'Cash', pay_cheque_no: '', pay_date: '', party: '', description: '', vat: '', tax: '' });
  const [dr, setDr] = useState(blank());
  const [cr, setCr] = useState(blank());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!id);

  useEffect(() => {
    if (!id) return;
    call(`/api/vouchers/${id}`).then((v) => {
      setF({ voucher_type: v.voucher_type, voucher_no: String(v.voucher_no).replace(/^[a-z]+_/, ''), voucher_date: v.voucher_date, pay_method: v.pay_method || 'Cash', pay_cheque_no: v.pay_cheque_no || '', pay_date: v.pay_date || '', party: v.party || '', description: v.description || '', vat: v.vat || '', tax: v.tax || '' });
      setDr(v.dr.length ? v.dr : blank()); setCr(v.cr.length ? v.cr : blank()); setLoading(false);
    }).catch((e) => { setErr(e.message); setLoading(false); });
  }, [id]);

  const diff = Math.round((sumLines(dr) - sumLines(cr)) * 100) / 100;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { ...f, voucher_no: f.voucher_no || undefined, dr, cr };
      const out = id ? await call(`/api/vouchers/${id}`, { method: 'PUT', body }) : await call('/api/vouchers', { method: 'POST', body });
      router.push(`/vouchers/${out.id}`);
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }

  return (
    <Page title={id ? 'Edit Voucher' : 'Voucher Entry'} sub="Every voucher needs equal DR and CR totals.">
      <Err>{err}</Err><Loading on={loading} />
      {!loading && (
        <form onSubmit={submit}>
          <Card>
            <div className="row">
              <Select label="Voucher type" value={f.voucher_type} onChange={set('voucher_type')} disabled={!!id} options={meta?.voucherTypes || ['Receipt Voucher']} />
              <Input label="Voucher no. (blank = automatic)" type="number" min="0" step="any" value={f.voucher_no} onChange={set('voucher_no')} disabled={!!id} />
              <Input label="Date" type="date" required value={f.voucher_date} onChange={set('voucher_date')} />
              <Select label="Payment method" value={f.pay_method} onChange={set('pay_method')} options={['Cash', 'Cheque', 'Bank Transfer', 'Online', 'Others']} />
              <Input label="Cheque / ref no." value={f.pay_cheque_no} onChange={set('pay_cheque_no')} />
              <Input label="Cheque / pay date" type="date" value={f.pay_date} onChange={set('pay_date')} />
            </div>
            <div className="row">
              <Field label="Party (customer / supplier)" cls="wide"><input list="parties-list" value={f.party} onChange={set('party')} autoComplete="off" /></Field>
              <Input label="VAT" cls="sm" type="number" min="0" step="0.01" value={f.vat} onChange={set('vat')} />
              <Input label="Tax" cls="sm" type="number" min="0" step="0.01" value={f.tax} onChange={set('tax')} />
            </div>
            <Field label="Description"><textarea rows={2} value={f.description} onChange={set('description')} /></Field>
          </Card>
          <div className="grid g2" style={{ marginBottom: 16 }}>
            <LinesEditor title="Debit (DR)" tone="var(--out)" lines={dr} onChange={setDr} />
            <LinesEditor title="Credit (CR)" tone="var(--in)" lines={cr} onChange={setCr} />
          </div>
          <div className="row">
            <button className="btn" disabled={busy || diff !== 0}>{busy ? 'Saving…' : id ? 'Update voucher' : 'Save voucher'}</button>
            <Link className="btn alt" href="/vouchers">Cancel</Link>
            <span style={{ color: diff === 0 ? 'var(--in)' : 'var(--out)', fontWeight: 600 }}>{diff === 0 ? '✓ DR = CR' : `Difference: ${money(diff)} (DR − CR)`}</span>
          </div>
        </form>
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- view / print / actions
export function VoucherView({ id }) {
  const router = useRouter();
  const { meta } = useMeta();
  const { data: v, error, loading, reload } = useApi(`/api/vouchers/${id}`);
  const [msg, setMsg, toast] = useToast();
  const [err, setErr] = useState('');
  const u = meta?.user;

  async function act(action) {
    setErr('');
    try { await call(`/api/vouchers/${id}/${action}`, { method: 'POST' }); setMsg(`Voucher ${action} done`); reload(); } catch (e) { setErr(e.message); }
  }
  async function del() {
    if (!confirm('Delete this voucher permanently?')) return;
    try { await call(`/api/vouchers/${id}`, { method: 'DELETE' }); router.push('/vouchers'); } catch (e) { setErr(e.message); }
  }

  return (
    <Page title={v ? `Voucher ${v.voucher_no}` : 'Voucher'}
      actions={v && (<>
        <button className="btn alt" onClick={() => window.print()}>Print</button>
        {u?.canUpdate && v.approval_status === 'pending' && <><button className="btn" onClick={() => act('approve')}>Approve</button><button className="btn red" onClick={() => act('reject')}>Reject</button></>}
        {u?.canUpdate && <Link className="btn alt" href={`/vouchers/${id}/edit`}>Edit</Link>}
        {u?.canUpdate && v.status !== 'Cancelled' && <button className="btn red" onClick={() => confirm('Cancel this voucher? It will be excluded from reports.') && act('cancel')}>Cancel voucher</button>}
        {u?.canDelete && <button className="btn red" onClick={del}>Delete</button>}
      </>)}>
      <Err>{error || err}</Err><Loading on={loading} />{toast}
      {v && (
        <div className="doc">
          <DocHeader title={v.voucher_type} sub={`Voucher No: ${v.voucher_no}`} />
          <div className="grid g3" style={{ marginBottom: 12 }}>
            <div><b>Date:</b> {v.voucher_date}</div><div><b>Party:</b> {v.party || '—'}</div><div><b>Payment:</b> {v.pay_method}{v.pay_cheque_no ? ` · ${v.pay_cheque_no}` : ''}</div>
            <div><b>Status:</b> <Badge tone={statusTone(v.status)}>{v.status}</Badge></div><div><b>Approval:</b> <Badge tone={statusTone(v.approval_status)}>{v.approval_status}</Badge></div>
            <div><b>VAT / Tax:</b> {money(v.vat)} / {money(v.tax)}</div>
          </div>
          <p><b>Description:</b> {v.description || '—'}</p>
          <table>
            <thead><tr><th>Account</th><th className="n">Debit</th><th className="n">Credit</th></tr></thead>
            <tbody>
              {v.dr.map((e, i) => <tr key={'d' + i}><td>{e.name}</td><td className="n">{money(e.amount)}</td><td /></tr>)}
              {v.cr.map((e, i) => <tr key={'c' + i}><td style={{ paddingLeft: 30 }}>{e.name}</td><td /><td className="n">{money(e.amount)}</td></tr>)}
            </tbody>
            <tfoot><tr><td>Total</td><td className="n">{money(v.dr.reduce((s, e) => s + e.amount, 0))}</td><td className="n">{money(v.cr.reduce((s, e) => s + e.amount, 0))}</td></tr></tfoot>
          </table>
          <div className="sig"><span>Prepared by</span><span>Checked by</span><span>Approved by</span></div>
        </div>
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- search / list
export function VoucherList({ preset = {}, title = 'Voucher Searching', selectable, onSelectChange, extraActions }) {
  const [f, setF] = useState({ q: '', type: '', status: '', approval: '', party: '', account: '', from: '', to: '', ...preset });
  const [applied, setApplied] = useState({ ...f });
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi('/api/vouchers', { ...applied, page, limit: 25 });
  const { meta } = useMeta();
  const [sel, setSel] = useState([]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (id) => { const n = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; setSel(n); onSelectChange?.(n); };

  const cols = [
    ...(selectable ? [{ key: 'sel', label: '', render: (r) => <input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} style={{ width: 'auto' }} /> }] : []),
    { key: 'voucher_date', label: 'Date' },
    { key: 'voucher_no', label: 'Voucher No', render: (r) => <Link href={`/vouchers/${r.id}`}>{r.voucher_no}</Link> },
    { key: 'voucher_type', label: 'Type' }, { key: 'party', label: 'Party' }, { key: 'description', label: 'Description', render: (r) => <span style={{ maxWidth: 360, display: 'inline-block' }}>{r.description}</span> },
    { key: 'total', label: 'Amount', num: true },
    { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: 'approval_status', label: 'Approval', render: (r) => <Badge tone={statusTone(r.approval_status)}>{r.approval_status}</Badge> },
  ];
  return (
    <Page title={title} actions={<>{extraActions}<Link className="btn" href="/vouchers/new">+ New voucher</Link></>}>
      <Card>
        <form className="row" onSubmit={(e) => { e.preventDefault(); setApplied({ ...f }); setPage(1); }}>
          <Input label="Search no. / description" value={f.q} onChange={set('q')} />
          <Select label="Type" blank="All" value={f.type} onChange={set('type')} options={meta?.voucherTypes || []} />
          <Select label="Status" blank="All" value={f.status} onChange={set('status')} options={['Pending', 'Done', 'Multiple', 'Cancelled']} />
          <Select label="Approval" blank="All" value={f.approval} onChange={set('approval')} options={['approved', 'pending', 'rejected']} />
          <Input label="Party" value={f.party} onChange={set('party')} />
          <Input label="Account contains" value={f.account} onChange={set('account')} />
          <Input label="From" type="date" cls="sm" value={f.from} onChange={set('from')} />
          <Input label="To" type="date" cls="sm" value={f.to} onChange={set('to')} />
          <button className="btn">Search</button>
          <button type="button" className="btn alt" onClick={() => { const c = { q: '', type: '', status: '', approval: '', party: '', account: '', from: '', to: '', ...preset }; setF(c); setApplied(c); setPage(1); }}>Reset</button>
        </form>
      </Card>
      <Err>{error}</Err><Loading on={loading && !data} />
      {data && <Card><Table cols={cols} rows={data.rows} /><Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} /></Card>}
    </Page>
  );
}

// ---------------------------------------------------------------- approval queue
export function ApprovalQueue() {
  const { data, error, loading, reload } = useApi('/api/vouchers', { approval: 'pending', limit: 100 });
  const { meta } = useMeta();
  const [err, setErr] = useState('');
  const [msg, , toast] = useToast();
  async function act(id, action) { setErr(''); try { await call(`/api/vouchers/${id}/${action}`, { method: 'POST' }); reload(); } catch (e) { setErr(e.message); } }
  const can = meta?.user?.canUpdate;
  return (
    <Page title="Approval Queue" sub="Vouchers entered by employees wait here until an Admin approves them.">
      <Err>{error || err}</Err><Loading on={loading && !data} />{toast}
      {data && <Card><Table rows={data.rows} empty="Nothing is waiting for approval." cols={[
        { key: 'voucher_date', label: 'Date' }, { key: 'voucher_no', label: 'Voucher', render: (r) => <Link href={`/vouchers/${r.id}`}>{r.voucher_no}</Link> },
        { key: 'voucher_type', label: 'Type' }, { key: 'party', label: 'Party' }, { key: 'description', label: 'Description' }, { key: 'total', label: 'Amount', num: true },
        { key: 'a', label: '', render: (r) => can ? <span className="row" style={{ margin: 0 }}><button className="btn sm" onClick={() => act(r.id, 'approve')}>Approve</button><button className="btn red sm" onClick={() => act(r.id, 'reject')}>Reject</button></span> : null },
      ]} /></Card>}
    </Page>
  );
}

// ---------------------------------------------------------------- journal merge
export function JournalMerge() {
  const router = useRouter();
  const [sel, setSel] = useState([]);
  const [err, setErr] = useState('');
  const [key, setKey] = useState(0);
  async function merge() {
    setErr('');
    try { const out = await call('/api/vouchers/merge-journals', { method: 'POST', body: { ids: sel } }); router.push(`/vouchers/${out.id}`); } catch (e) { setErr(e.message); }
  }
  return (
    <div>
      <Err>{err}</Err>
      <VoucherList key={key} title="Journal Voucher (merge pending journals)" preset={{ type: 'Journal', status: 'Pending' }} selectable onSelectChange={setSel}
        extraActions={<button className="btn alt" disabled={!sel.length} onClick={merge}>Merge {sel.length || ''} selected into one journal</button>} />
    </div>
  );
}
