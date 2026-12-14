'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { call, money, today } from '@/lib/client';
import { useApi, useMeta, Page, Card, Err, Loading, Table, Select, Input, Field, Badge, statusTone, Modal, useToast, DocHeader, HeadInput } from '@/components/ui';

const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function InvoiceList() {
  const [f, setF] = useState({ q: '', status: '' });
  const [applied, setApplied] = useState(f);
  const { data, error, loading } = useApi('/api/invoices', applied);
  return (
    <Page title="Invoices" actions={<Link className="btn" href="/invoices/new">+ New invoice</Link>}>
      <Card><form className="row" onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
        <Input label="Search invoice / customer" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <Select label="Status" blank="All" cls="sm" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} options={['draft', 'sent', 'partial', 'paid', 'cancelled']} />
        <button className="btn">Search</button></form></Card>
      <Err>{error}</Err><Loading on={loading && !data} />
      {data && <Card><Table exportName="invoices" rows={data.rows} cols={[
        { key: 'invoice_no', label: 'Invoice', render: (r) => <Link href={`/invoices/${r.id}`}>{r.invoice_no}</Link> }, { key: 'invoice_date', label: 'Date' }, { key: 'due_date', label: 'Due' }, { key: 'customer_name', label: 'Customer' },
        { key: 'total_amount', label: 'Total', num: true }, { key: 'paid_amount', label: 'Paid', num: true }, { key: 'balance', label: 'Balance', num: true },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={r.overdue ? 'bad' : statusTone(r.status)}>{r.overdue ? 'overdue' : r.status}</Badge> }]} /></Card>}
    </Page>
  );
}

export function InvoiceForm({ id }) {
  const router = useRouter();
  const [f, setF] = useState({ invoice_date: today(), due_date: addDays(today(), 30), customer_name: '', customer_address: '', notes: '', status: 'sent' });
  const [items, setItems] = useState([{ description: '', account_name: '', amount: '' }]);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(!!id);
  useEffect(() => {
    if (!id) return;
    call(`/api/invoices/${id}`).then((i) => { setF({ invoice_date: i.invoice_date, due_date: i.due_date, customer_name: i.customer_name, customer_address: i.customer_address || '', notes: i.notes || '', status: i.status }); setItems(i.items.length ? i.items : items); setLoading(false); }).catch((e) => { setErr(e.message); setLoading(false); });
    // eslint-disable-next-line
  }, [id]);
  const total = items.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setItem = (i, p) => setItems(items.map((x, k) => (k === i ? { ...x, ...p } : x)));
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const out = await call(id ? `/api/invoices/${id}` : '/api/invoices', { method: id ? 'PUT' : 'POST', body: { ...f, items } }); router.push(`/invoices/${id || out.id}`); } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <Page title={id ? 'Edit Invoice' : 'New Invoice'}>
      <Err>{err}</Err><Loading on={loading} />
      {!loading && <form onSubmit={submit}>
        <Card><div className="row">
          <Field label="Customer" cls="wide"><input list="parties-list" required value={f.customer_name} onChange={set('customer_name')} autoComplete="off" /></Field>
          <Input label="Invoice date" type="date" required cls="sm" value={f.invoice_date} onChange={set('invoice_date')} />
          <Input label="Due date" type="date" required cls="sm" value={f.due_date} onChange={set('due_date')} />
          {id && <Select label="Status" cls="sm" value={f.status} onChange={set('status')} options={['draft', 'sent', 'cancelled']} />}
        </div><Field label="Customer address"><textarea rows={2} value={f.customer_address} onChange={set('customer_address')} /></Field></Card>
        <Card title="Line items"><table className="lines"><thead><tr><th>Description</th><th>Income account (optional)</th><th className="n">Amount</th><th /></tr></thead><tbody>
          {items.map((it, i) => <tr key={i}>
            <td><input value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} /></td>
            <td><HeadInput value={it.account_name || ''} onChange={(v) => setItem(i, { account_name: v })} /></td>
            <td><input type="number" min="0" step="0.01" value={it.amount} onChange={(e) => setItem(i, { amount: e.target.value })} style={{ textAlign: 'right' }} /></td>
            <td>{items.length > 1 && <button type="button" className="btn red sm" onClick={() => setItems(items.filter((_, k) => k !== i))}>✕</button>}</td></tr>)}
        </tbody></table>
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}><button type="button" className="btn alt sm" onClick={() => setItems([...items, { description: '', account_name: '', amount: '' }])}>+ Add line</button><b>Total: ৳ {money(total)}</b></div></Card>
        <Field label="Notes"><textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="row" style={{ marginTop: 12 }}><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save invoice'}</button><Link className="btn alt" href="/invoices">Cancel</Link></div>
      </form>}
    </Page>
  );
}

export function InvoiceView({ id }) {
  const router = useRouter();
  const { meta } = useMeta();
  const { data: i, error, loading, reload } = useApi(`/api/invoices/${id}`);
  const [pay, setPay] = useState(null); const [err, setErr] = useState(''); const [, setMsg, toast] = useToast();
  async function doPay(e) { e.preventDefault(); try { await call(`/api/invoices/${id}/payment`, { method: 'POST', body: { amount: pay } }); setPay(null); setMsg('Payment recorded'); reload(); } catch (e2) { setErr(e2.message); } }
  async function del() { if (!confirm('Delete this invoice?')) return; try { await call(`/api/invoices/${id}`, { method: 'DELETE' }); router.push('/invoices'); } catch (e) { setErr(e.message); } }
  const bal = i ? i.total_amount - i.paid_amount : 0;
  return (
    <Page title={i ? `Invoice ${i.invoice_no}` : 'Invoice'} actions={i && <>
      <button className="btn alt" onClick={() => window.print()}>Print</button>
      {bal > 0.004 && i.status !== 'cancelled' && <button className="btn" onClick={() => { setPay(String(bal)); setErr(''); }}>Record payment</button>}
      {meta?.user?.canUpdate && <Link className="btn alt" href={`/invoices/${id}/edit`}>Edit</Link>}
      {meta?.user?.canDelete && <button className="btn red" onClick={del}>Delete</button>}</>}>
      <Err>{error || err}</Err><Loading on={loading} />{toast}
      {i && <div className="doc"><DocHeader title="INVOICE" sub={i.invoice_no} />
        <div className="grid g2" style={{ marginBottom: 12 }}><div><b>Bill to:</b><br />{i.customer_name}<br />{i.customer_address}</div><div style={{ textAlign: 'right' }}>Date: {i.invoice_date}<br />Due: {i.due_date}<br />Status: <Badge tone={statusTone(i.status)}>{i.status}</Badge></div></div>
        <table><thead><tr><th>Description</th><th>Account</th><th className="n">Amount</th></tr></thead><tbody>{i.items.map((x, k) => <tr key={k}><td>{x.description}</td><td>{x.account_name}</td><td className="n">{money(x.amount)}</td></tr>)}</tbody>
          <tfoot><tr><td colSpan={2}>Total</td><td className="n">{money(i.total_amount)}</td></tr><tr><td colSpan={2}>Paid</td><td className="n">{money(i.paid_amount)}</td></tr><tr><td colSpan={2}>Balance due</td><td className="n">{money(bal)}</td></tr></tfoot></table>
        {i.notes && <p><b>Notes:</b> {i.notes}</p>}<div className="sig"><span>Prepared by</span><span>Authorised signature</span></div></div>}
      {pay !== null && <Modal title="Record payment" onClose={() => setPay(null)}><Err>{err}</Err><form onSubmit={doPay}><Input label="Amount" type="number" step="0.01" min="0.01" required value={pay} onChange={(e) => setPay(e.target.value)} /><div className="row" style={{ marginTop: 12 }}><button className="btn">Save payment</button></div></form></Modal>}
    </Page>
  );
}
