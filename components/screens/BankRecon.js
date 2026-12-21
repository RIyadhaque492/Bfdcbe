'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { call, money, today } from '@/lib/client';
import { useApi, useMeta, Page, Card, Err, Loading, Table, Input, Kpi, Badge } from '@/components/ui';

export function BankStatements() {
  const { data, error, loading } = useApi('/api/bank-statements');
  return (
    <Page title="Bank Reconciliation" sub="Import a bank statement and tick each line that matches your books." actions={<Link className="btn" href="/bank-reconciliation/new">+ New statement</Link>}>
      <Err>{error}</Err><Loading on={loading && !data} />
      {data && <Card><Table rows={data.rows} cols={[
        { key: 'statement_date', label: 'Date', render: (r) => <Link href={`/bank-reconciliation/${r.id}`}>{r.statement_date}</Link> }, { key: 'bank_name', label: 'Bank' }, { key: 'account_no', label: 'Account' },
        { key: 'opening_balance', label: 'Opening', num: true }, { key: 'closing_balance', label: 'Closing', num: true },
        { key: 'm', label: 'Reconciled', render: (r) => <Badge tone={r.matched === r.lines && r.lines ? 'ok' : 'warn'}>{r.matched} / {r.lines}</Badge> }]} /></Card>}
    </Page>
  );
}

const parseLines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const [transaction_date, description, reference_no, debit, credit] = l.split(',').map((x) => x.trim());
  return { transaction_date, description, reference_no, debit: Number(debit) || 0, credit: Number(credit) || 0 };
});

export function BankStatementForm() {
  const router = useRouter();
  const [f, setF] = useState({ bank_name: '', account_no: '', statement_date: today(), opening_balance: '', closing_balance: '' });
  const [text, setText] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const out = await call('/api/bank-statements', { method: 'POST', body: { ...f, lines: parseLines(text) } }); router.push(`/bank-reconciliation/${out.id}`); } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Page title="New Bank Statement">
      <Err>{err}</Err>
      <form onSubmit={submit}>
        <Card><div className="row">
          <Input label="Bank name (as in your account head names)" required value={f.bank_name} onChange={set('bank_name')} /><Input label="Account no." required value={f.account_no} onChange={set('account_no')} />
          <Input label="Statement date" type="date" required cls="sm" value={f.statement_date} onChange={set('statement_date')} />
          <Input label="Opening balance" type="number" step="0.01" cls="sm" value={f.opening_balance} onChange={set('opening_balance')} /><Input label="Closing balance" type="number" step="0.01" cls="sm" value={f.closing_balance} onChange={set('closing_balance')} />
        </div></Card>
        <Card title="Statement lines — one per row: date, description, reference, debit (withdrawal), credit (deposit)">
          <textarea className="ta" rows={10} placeholder={'2026-07-05,Cheque deposit,CHQ-1021,0,50000\n2026-07-09,Bank charge,,250,0'} value={text} onChange={(e) => setText(e.target.value)} style={{ fontFamily: 'monospace' }} />
          <p style={{ color: 'var(--mute)' }}>{parseLines(text).length} line(s) detected. Dates must be YYYY-MM-DD.</p>
        </Card>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save statement'}</button>
      </form>
    </Page>
  );
}

export function BankStatementView({ id }) {
  const { meta } = useMeta();
  const { data: s, error, loading, reload } = useApi(`/api/bank-statements/${id}`);
  const [err, setErr] = useState('');
  async function rec(line, reconciled, voucher_id) {
    setErr('');
    try { await call(`/api/bank-statements/${id}/reconcile`, { method: 'POST', body: { line_id: line.id, reconciled, voucher_id } }); reload(); } catch (e) { setErr(e.message); }
  }
  // a bank credit (deposit) corresponds to a Dr entry in our bank account head, and vice-versa
  const candidates = (l) => (s?.candidates || []).filter((c) => Math.abs(c.amount - (l.credit || l.debit)) < 0.005 && c.cr_dr === (l.credit ? 'dr' : 'cr'));
  const can = meta?.user?.canUpdate;
  return (
    <Page title={s ? `${s.bank_name} — ${s.statement_date}` : 'Statement'} sub={s ? `Account ${s.account_no}` : ''} actions={<Link className="btn alt" href="/bank-reconciliation">Back</Link>}>
      <Err>{error || err}</Err><Loading on={loading && !s} />
      {s && <>
        <div className="kpis"><Kpi label="Opening balance" value={money(s.opening_balance)} /><Kpi label="Closing balance" value={money(s.closing_balance)} /><Kpi label="Lines reconciled" value={`${s.matched} / ${s.lines.length}`} tone="in" /><Kpi label="Unreconciled net (credit − debit)" value={money(s.unreconciledNet)} tone="warn" /></div>
        <Card><Table rows={s.lines} cols={[
          { key: 'r', label: '✓', render: (l) => <input type="checkbox" style={{ width: 'auto' }} disabled={!can} checked={l.reconciled} onChange={(e) => rec(l, e.target.checked, l.matched_voucher_id)} /> },
          { key: 'transaction_date', label: 'Date' }, { key: 'description', label: 'Description' }, { key: 'reference_no', label: 'Reference' }, { key: 'debit', label: 'Debit', num: true }, { key: 'credit', label: 'Credit', num: true },
          { key: 'm', label: 'Matching book entry', render: (l) => {
            const c = candidates(l);
            if (l.matched_voucher_id) return <Link href={`/vouchers/${l.matched_voucher_id}`}>voucher #{l.matched_voucher_id}</Link>;
            return can && c.length ? <select defaultValue="" onChange={(e) => e.target.value && rec(l, true, Number(e.target.value))}><option value="">{c.length} possible match(es)…</option>{c.map((x) => <option key={x.voucher_id + x.account_name} value={x.voucher_id}>{x.voucher_no} · {x.date} · {money(x.amount)}</option>)}</select> : <span style={{ color: 'var(--mute)' }}>—</span>;
          } }]} /></Card>
      </>}
    </Page>
  );
}
