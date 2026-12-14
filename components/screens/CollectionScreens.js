'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { call, money, today } from '@/lib/client';
import { useApi, useMeta, Page, Card, Err, Loading, Table, Pager, Select, Input, Field, Badge, statusTone, useToast } from '@/components/ui';
import LinesEditor, { sumLines } from '@/components/LinesEditor';

const blank = () => [{ name: '', amount: '' }];

export function CollectionForm({ id }) {
  const router = useRouter();
  const [f, setF] = useState({ collection_date: today(), bill_section: '', customer_name: '', collection_type: 'Cash', type_name: '', type_cheque: '', type_date: '', description: '' });
  const [dr, setDr] = useState(blank());
  const [cr, setCr] = useState(blank());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!id);
  useEffect(() => {
    if (!id) return;
    call(`/api/collections/${id}`).then((c) => {
      setF({ collection_date: c.collection_date, bill_section: c.bill_section || '', customer_name: c.customer_name || '', collection_type: c.collection_type || 'Cash', type_name: c.type_name || '', type_cheque: c.type_cheque || '', type_date: c.type_date || '', description: c.description || '' });
      setDr(c.dr.length ? c.dr : blank()); setCr(c.cr.length ? c.cr : blank()); setLoading(false);
    }).catch((e) => { setErr(e.message); setLoading(false); });
  }, [id]);
  const diff = Math.round((sumLines(dr) - sumLines(cr)) * 100) / 100;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await call(id ? `/api/collections/${id}` : '/api/collections', { method: id ? 'PUT' : 'POST', body: { ...f, dr, cr } }); router.push('/collections'); } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <Page title={id ? 'Edit Collection' : 'Collection Entry'} sub="Record money received. Later, select collections in 'Cash Collection Voucher' to turn them into one receipt voucher.">
      <Err>{err}</Err><Loading on={loading} />
      {!loading && (
        <form onSubmit={submit}>
          <Card>
            <div className="row">
              <Input label="Date" type="date" required value={f.collection_date} onChange={set('collection_date')} />
              <Input label="Bill / section" value={f.bill_section} onChange={set('bill_section')} />
              <Field label="Customer / party" cls="wide"><input list="parties-list" value={f.customer_name} onChange={set('customer_name')} autoComplete="off" /></Field>
            </div>
            <div className="row">
              <Select label="Collection type" value={f.collection_type} onChange={set('collection_type')} options={['Cash', 'Cheque', 'Bank Transfer', 'Online', 'Others']} />
              <Input label="Bank / type name" value={f.type_name} onChange={set('type_name')} />
              <Input label="Cheque / ref no." value={f.type_cheque} onChange={set('type_cheque')} />
              <Input label="Cheque / ref date" type="date" value={f.type_date} onChange={set('type_date')} />
            </div>
            <Field label="Description"><textarea rows={2} value={f.description} onChange={set('description')} /></Field>
          </Card>
          <div className="grid g2" style={{ marginBottom: 16 }}>
            <LinesEditor title="Debit (DR)" tone="var(--out)" lines={dr} onChange={setDr} />
            <LinesEditor title="Credit (CR)" tone="var(--in)" lines={cr} onChange={setCr} />
          </div>
          <div className="row">
            <button className="btn" disabled={busy || diff !== 0}>{busy ? 'Saving…' : 'Save collection'}</button>
            <Link className="btn alt" href="/collections">Cancel</Link>
            <span style={{ color: diff === 0 ? 'var(--in)' : 'var(--out)', fontWeight: 600 }}>{diff === 0 ? '✓ DR = CR' : `Difference: ${money(diff)}`}</span>
          </div>
        </form>
      )}
    </Page>
  );
}

export function CollectionList() {
  const { meta } = useMeta();
  const [f, setF] = useState({ q: '', status: '', from: '', to: '' });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi('/api/collections', { ...applied, page, limit: 25 });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function del(id) { if (!confirm('Delete this collection?')) return; try { await call(`/api/collections/${id}`, { method: 'DELETE' }); reload(); } catch (e) { setErr(e.message); } }
  return (
    <Page title="Collections" actions={<Link className="btn" href="/collections/new">+ New collection</Link>}>
      <Card>
        <form className="row" onSubmit={(e) => { e.preventDefault(); setApplied({ ...f }); setPage(1); }}>
          <Input label="Search customer / description" value={f.q} onChange={set('q')} />
          <Select label="Status" blank="All" value={f.status} onChange={set('status')} options={[{ value: 'visible', label: 'Not yet in a voucher' }, { value: 'done', label: 'Converted to voucher' }]} />
          <Input label="From" type="date" cls="sm" value={f.from} onChange={set('from')} /><Input label="To" type="date" cls="sm" value={f.to} onChange={set('to')} />
          <button className="btn">Search</button>
        </form>
      </Card>
      <Err>{error || err}</Err><Loading on={loading && !data} />
      {data && <Card><Table rows={data.rows} cols={[
        { key: 'collection_date', label: 'Date' }, { key: 'id', label: 'Memo', render: (r) => `memo-${r.id}` }, { key: 'customer_name', label: 'Customer' }, { key: 'bill_section', label: 'Section' },
        { key: 'collection_type', label: 'Type' }, { key: 'collection_amount', label: 'Amount', num: true },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'done' ? 'ok' : 'warn'}>{r.status === 'done' ? 'in voucher' : 'open'}</Badge> },
        { key: 'a', label: '', render: (r) => r.status === 'visible' && (<span className="row" style={{ margin: 0 }}>{meta?.user?.canUpdate && <Link className="btn alt sm" href={`/collections/${r.id}/edit`}>Edit</Link>}{meta?.user?.canDelete && <button className="btn red sm" onClick={() => del(r.id)}>Delete</button>}</span>) },
      ]} /><Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} /></Card>}
    </Page>
  );
}

// Cash Collection Voucher: tick collections -> one receipt voucher
export function CashCollection() {
  const router = useRouter();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { data, error, loading } = useApi('/api/collections', { status: 'visible', from, to, limit: 500 });
  const [sel, setSel] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = data?.rows || [];
  const total = rows.filter((r) => sel.includes(r.id)).reduce((s, r) => s + r.collection_amount, 0);
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  async function create() {
    setErr(''); setBusy(true);
    try { const out = await call('/api/collections/merge', { method: 'POST', body: { ids: sel } }); router.push(`/vouchers/${out.id}`); } catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <Page title="Cash Collection Voucher" sub="Select open collections to create one Receipt Voucher (status Done)."
      actions={<button className="btn" disabled={!sel.length || busy} onClick={create}>Create receipt voucher ({sel.length}) · ৳ {money(total)}</button>}>
      <Card><div className="row"><Input label="From" type="date" cls="sm" value={from} onChange={(e) => setFrom(e.target.value)} /><Input label="To" type="date" cls="sm" value={to} onChange={(e) => setTo(e.target.value)} />
        <button className="btn alt" onClick={() => setSel(rows.map((r) => r.id))}>Select all</button><button className="btn alt" onClick={() => setSel([])}>Clear</button></div></Card>
      <Err>{error || err}</Err><Loading on={loading && !data} />
      {data && <Card><Table rows={rows} empty="No open collections." cols={[
        { key: 's', label: '', render: (r) => <input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} style={{ width: 'auto' }} /> },
        { key: 'collection_date', label: 'Date' }, { key: 'id', label: 'Memo', render: (r) => `memo-${r.id}` }, { key: 'customer_name', label: 'Customer' },
        { key: 'collection_type', label: 'Type' }, { key: 'description', label: 'Description' }, { key: 'collection_amount', label: 'Amount', num: true },
      ]} /></Card>}
    </Page>
  );
}
