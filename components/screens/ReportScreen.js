'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { money, moneyOrBlank, int, currentFYClient, fyRange, today } from '@/lib/client';
import { useApi, useMeta, Page, Card, Err, Loading, Table, Select, Input, FySelect, HeadInput, Field, Kpi, Badge, statusTone, DocHeader } from '@/components/ui';

const N = (key, label) => ({ key, label, num: true });
const M = (key, label) => ({ key, label, num: true, render: (r) => moneyOrBlank(r[key]) });
const sum = (rows, k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);

// ---- shared table renderers ----
const tbCols = [{ key: 'grp', label: 'Group' }, { key: 'sub', label: 'Subsidiary A/C' }, { key: 'name', label: 'Control A/C' }, N('opening', 'Opening'), M('dr', 'Debit'), M('cr', 'Credit'), N('closing', 'Closing')];
const ledgerCols = [{ key: 'date', label: 'Date' }, { key: 'voucher_no', label: 'Voucher', render: (r) => <Link href={`/vouchers/${r.voucher_id}`}>{r.voucher_no}</Link> }, { key: 'description', label: 'Description' }, M('dr', 'Debit'), M('cr', 'Credit'), N('balance', 'Balance')];
function LedgerTable({ d, name }) {
  const rows = [{ id: 'open', date: '', voucher_no: '', description: 'Opening balance', dr: 0, cr: 0, balance: d.opening, voucher_id: null }, ...d.lines.map((l, i) => ({ ...l, id: i }))];
  return <Table exportName={name} cols={ledgerCols.map((c) => (c.key === 'voucher_no' ? { ...c, render: (r) => (r.voucher_id ? <Link href={`/vouchers/${r.voucher_id}`}>{r.voucher_no}</Link> : '') } : c))} rows={rows}
    foot={['', '', 'Total / closing balance', money(d.totals.dr), money(d.totals.cr), money(d.closing)]} />;
}
const headRowsCols = (label) => [{ key: 'name', label }, N('opening', 'Opening'), M('dr', 'Debit'), M('cr', 'Credit'), N('closing', 'Closing')];

function Sides({ left, right, leftTitle, rightTitle, leftTotal, rightTotal }) {
  return (
    <div className="grid g2">
      <Card title={leftTitle}><Table cols={[{ key: 'label', label: 'Particulars' }, N('amount', 'Amount')]} rows={left} foot={['Total', money(leftTotal)]} /></Card>
      <Card title={rightTitle}><Table cols={[{ key: 'label', label: 'Particulars' }, N('amount', 'Amount')]} rows={right} foot={['Total', money(rightTotal)]} /></Card>
    </div>
  );
}

// ---- registry ----
// params: range | head | control | sub | party | fy | asof | kind | bankhead
export const REPORTS = {
  'chart-of-accounts': {
    title: 'Chart of Accounts', api: 'chart-of-accounts', params: [],
    render: (d) => (
      <Card><div className="tw"><table><thead><tr><th>Group</th><th>Subsidiary A/C</th><th>Control A/C</th><th>Account head</th><th>Status</th></tr></thead><tbody>
        {d.rows.flatMap((s) => [
          <tr key={'s' + s.id} className="grp"><td>{s.accounts_group}</td><td colSpan={4}>{s.account_name}</td></tr>,
          ...s.controls.flatMap((c) => [<tr key={'c' + c.id}><td /><td /><td><b>{c.account_name}</b></td><td colSpan={2} /></tr>, ...c.heads.map((h) => <tr key={'h' + h.id}><td /><td /><td /><td>{h.name}</td><td>{h.is_status}</td></tr>)]),
        ])}
      </tbody></table></div></Card>
    ),
  },
  'trial-balance': {
    title: 'Trial Balance', api: 'trial-balance', params: ['range'],
    render: (d) => (<><div className="kpis"><Kpi label="Total Debit" value={money(d.totals.dr)} tone="out" /><Kpi label="Total Credit" value={money(d.totals.cr)} tone="in" /><Kpi label="Difference (Dr − Cr)" value={money(d.totals.dr - d.totals.cr)} tone="warn" /></div>
      <Card><Table exportName="trial-balance" cols={tbCols} rows={d.rows} foot={['', '', 'Total', money(d.totals.opening), money(d.totals.dr), money(d.totals.cr), money(d.totals.closing)]} /></Card></>),
  },
  'ac-head-ledger': { title: 'Account Head Ledger', api: 'ac-head-ledger', params: ['range', 'head'], need: ['head'], render: (d) => <Card title={d.head}><LedgerTable d={d} name="ac-head-ledger" /></Card> },
  'control-ledger': {
    title: 'Control A/C Ledger', api: 'control-ledger', params: ['range', 'control'], need: ['control'],
    render: (d) => <Card title={d.control}><Table exportName="control-ledger" cols={headRowsCols('Account head')} rows={d.rows} foot={['Total', money(d.totals.opening), money(d.totals.dr), money(d.totals.cr), money(d.totals.closing)]} /></Card>,
  },
  'sub-ledger': {
    title: 'Subsidiary A/C Ledger', api: 'sub-ledger', params: ['range', 'sub'], need: ['sub'],
    render: (d) => <Card title={d.sub}><Table exportName="sub-ledger" cols={headRowsCols('Control A/C')} rows={d.rows} foot={['Total', money(d.totals.opening), money(d.totals.dr), money(d.totals.cr), money(d.totals.closing)]} /></Card>,
  },
  'party-ledger': { title: 'Party Ledger', sub: 'Receivable (“Bills Receivable”) accounts of one party', api: 'party-ledger', params: ['range', 'party'], need: ['party'], render: (d) => <Card title={d.party}><LedgerTable d={d} name="party-ledger" /></Card> },
  'all-party-ledger': {
    title: 'All Party Ledger', api: 'all-party-ledger', params: ['range'],
    render: (d) => <Card><Table exportName="all-party-ledger" cols={[{ key: 'party', label: 'Party', render: (r) => <Link href={`/reports/party-ledger?party=${encodeURIComponent(r.party)}`}>{r.party}</Link> }, N('opening', 'Opening'), M('dr', 'Debit'), M('cr', 'Credit'), N('closing', 'Closing')]} rows={d.rows} foot={['Total', money(d.totals.opening), money(d.totals.dr), money(d.totals.cr), money(d.totals.closing)]} /></Card>,
  },
  'control-summary': {
    title: 'Control A/C Summary', api: 'control-summary', params: ['range'],
    render: (d) => <Card><Table exportName="control-summary" cols={[{ key: 'group', label: 'Group' }, M('dr', 'Debit'), M('cr', 'Credit'), N('balance', 'Balance')]} rows={d.rows} foot={['Total', money(d.totals.dr), money(d.totals.cr), money(d.totals.dr - d.totals.cr)]} /></Card>,
  },
  'control-balance': {
    title: 'Control A/C Balance', api: 'control-balance', params: ['range'],
    render: (d) => <Card><Table exportName="control-balance" cols={tbCols} rows={d.rows} foot={['', '', 'Total', money(d.totals.opening), money(d.totals.dr), money(d.totals.cr), money(d.totals.closing)]} /></Card>,
  },
  trading: {
    title: 'Trading Account', api: 'trading', params: ['range'],
    render: (d) => {
      const exp = d.rows.filter((r) => r.group === 'Expenses').map((r) => ({ label: `${r.sub} — ${r.control}`, amount: r.amount }));
      const inc = d.rows.filter((r) => r.group === 'Income').map((r) => ({ label: `${r.sub} — ${r.control}`, amount: -r.amount }));
      return <><div className="kpis"><Kpi label="Income" value={money(d.income)} tone="in" /><Kpi label="Direct expenses" value={money(d.expense)} tone="out" /><Kpi label="Gross profit" value={money(d.grossProfit)} tone="warn" /></div>
        <Sides leftTitle="Expenses (Dr)" rightTitle="Income (Cr)" left={[...exp, ...(d.grossProfit > 0 ? [{ label: 'Gross profit c/d', amount: d.grossProfit }] : [])]} right={[...inc, ...(d.grossProfit < 0 ? [{ label: 'Gross loss c/d', amount: -d.grossProfit }] : [])]} leftTotal={Math.max(d.expense, d.income)} rightTotal={Math.max(d.expense, d.income)} /></>;
    },
  },
  'profit-loss': {
    title: 'Profit & Loss Account', api: 'profit-loss', params: ['range'],
    render: (d) => {
      const exp = d.rows.filter((r) => r.group === 'Expenses').map((r) => ({ label: `${r.sub} — ${r.control}`, amount: r.amount }));
      const inc = d.rows.filter((r) => r.group === 'Income').map((r) => ({ label: `${r.sub} — ${r.control}`, amount: -r.amount }));
      return <><div className="kpis"><Kpi label="Gross profit (trading)" value={money(d.grossProfit)} /><Kpi label="Other income" value={money(d.otherIncome)} tone="in" /><Kpi label="Other expenses" value={money(d.otherExpense)} tone="out" /><Kpi label="Net profit / (loss)" value={money(d.netProfit)} tone="warn" /></div>
        <Sides leftTitle="Expenses (Dr)" rightTitle="Income (Cr)" left={[...exp, ...(d.netProfit > 0 ? [{ label: 'Net profit', amount: d.netProfit }] : [])]} right={[{ label: 'Gross profit b/d', amount: d.grossProfit }, ...inc]} leftTotal={d.otherExpense + Math.max(d.netProfit, 0)} rightTotal={d.grossProfit + d.otherIncome} /></>;
    },
  },
  'balance-sheet': {
    title: 'Balance Sheet', sub: 'Balances as at the end date (opening balances + all earlier vouchers)', api: 'balance-sheet', params: ['range'],
    render: (d) => (<>
      <div className="kpis"><Kpi label="Total assets" value={money(d.totalAssets)} tone="in" /><Kpi label="Liabilities + profit" value={money(d.totalLiabilities)} tone="out" /><Kpi label="Difference" value={money(d.difference)} tone="warn" /></div>
      {Math.abs(d.difference) > 0.5 && <div className="err">Assets and liabilities differ by {money(d.difference)}. Check Reports → Data Integrity Check (unbalanced vouchers or opening balances that do not net to zero).</div>}
      <Sides leftTitle="Assets" rightTitle="Liabilities & capital"
        left={d.assets.map((r) => ({ label: `${r.sub} — ${r.control}`, amount: r.balance }))}
        right={[...d.liabilities.map((r) => ({ label: `${r.sub} — ${r.control}`, amount: -r.balance })), { label: 'Accumulated profit / (loss)', amount: d.profitCumulative }]}
        leftTotal={d.totalAssets} rightTotal={d.totalLiabilities} /></>),
  },
  'bank-book': {
    title: 'Bank Book', api: 'bank-book', params: ['range', 'bankhead'],
    render: (d) => (<>{d.accounts.map((a) => <Card key={a.head} title={a.head}><LedgerTable d={a} name={`bank-${a.head}`} /></Card>)}{!d.accounts.length && <Card><div className="empty">No bank transactions in this period.</div></Card>}</>),
  },
  'voucher-by-date': {
    title: 'Voucher By Date', api: 'voucher-by-date', params: ['range'],
    render: (d) => (<>{d.days.map((day) => <Card key={day.date} title={`${day.date} — ৳ ${money(day.total)}`}><Table cols={[{ key: 'voucher_no', label: 'Voucher', render: (r) => <Link href={`/vouchers/${r.id}`}>{r.voucher_no}</Link> }, { key: 'voucher_type', label: 'Type' }, { key: 'description', label: 'Description' }, N('total', 'Amount'), { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }]} rows={day.vouchers} /></Card>)}{!d.days.length && <Card><div className="empty">No vouchers in this period.</div></Card>}</>),
  },
  'cancelled-vouchers': {
    title: 'Cancelled / Merged Vouchers', api: 'cancelled-vouchers', params: ['range'],
    render: (d) => <Card><Table exportName="cancelled-vouchers" cols={[{ key: 'date', label: 'Date' }, { key: 'voucher_no', label: 'Voucher', render: (r) => <Link href={`/vouchers/${r.id}`}>{r.voucher_no}</Link> }, { key: 'voucher_type', label: 'Type' }, { key: 'description', label: 'Description' }, M('dr', 'Debit'), M('cr', 'Credit'), { key: 'status', label: 'Status' }]} rows={d.rows} foot={['', '', '', 'Total', money(d.totals.dr), money(d.totals.cr), '']} /></Card>,
  },
  'profit-margin': {
    title: 'Profit Margin', api: 'profit-margin', params: ['range'],
    render: (d) => (<><div className="kpis"><Kpi label="Total income" value={money(d.income)} tone="in" /><Kpi label="Gross profit" value={money(d.grossProfit)} /><Kpi label="Gross margin" value={d.grossMarginPct == null ? '—' : d.grossMarginPct.toFixed(1) + '%'} tone="warn" /><Kpi label="Net profit" value={money(d.netProfit)} /><Kpi label="Net margin" value={d.netMarginPct == null ? '—' : d.netMarginPct.toFixed(1) + '%'} tone="warn" /></div>
      <Card><Table cols={[{ key: 'group', label: 'Group' }, { key: 'sub', label: 'Subsidiary A/C' }, { key: 'control', label: 'Control A/C' }, N('amount', 'Net amount (Dr − Cr)')]} rows={d.rows} /></Card></>),
  },
  aging: {
    title: 'AR / AP Aging', sub: 'Payments are matched to the oldest bills first (FIFO).', api: 'aging', params: ['asof', 'kind'],
    render: (d) => <Card><Table exportName={`aging-${d.kind}`} cols={[{ key: 'party', label: 'Party' }, M('b0', '0–30 days'), M('b30', '31–60'), M('b60', '61–90'), M('b90', '90+ days'), N('total', 'Total outstanding'), M('advance', 'Unapplied')]} rows={d.rows} foot={['Total', money(d.totals.b0), money(d.totals.b30), money(d.totals.b60), money(d.totals.b90), money(d.totals.total), '']} /></Card>,
  },
  'party-outstanding': {
    title: 'Party Outstanding', api: 'party-outstanding', params: ['asof'],
    render: (d) => <Card><Table exportName="party-outstanding" cols={[{ key: 'party', label: 'Party' }, N('opening', 'Opening'), M('dr', 'Debit'), M('cr', 'Credit'), N('closing', 'Outstanding')]} rows={d.rows} foot={['Total', '', '', '', money(d.total)]} /></Card>,
  },
  mis: {
    title: 'MIS Report', api: 'mis', params: ['fy'],
    render: (d) => <Card><Table exportName="mis" cols={[{ key: 'month', label: 'Month' }, { key: 'vouchers', label: 'Vouchers', num: true, render: (r) => int(r.vouchers) }, N('income', 'Income'), N('expense', 'Expense'), N('net', 'Net')]} rows={d.rows} foot={['Total', int(d.totals.vouchers), money(d.totals.income), money(d.totals.expense), money(d.totals.income - d.totals.expense)]} /></Card>,
  },
  tax: {
    title: 'Tax / VAT Report', api: 'tax', params: ['fy'],
    render: (d) => <Card><Table exportName="tax-report" cols={[{ key: 'date', label: 'Date' }, { key: 'voucher_no', label: 'Voucher', render: (r) => <Link href={`/vouchers/${r.id}`}>{r.voucher_no}</Link> }, { key: 'voucher_type', label: 'Type' }, { key: 'party', label: 'Party' }, N('vat', 'VAT'), N('tax', 'Tax')]} rows={d.rows} foot={['', '', '', 'Total', money(d.totals.vat), money(d.totals.tax)]} /></Card>,
  },
  'budget-vs-actual': {
    title: 'Budget vs Actual', api: 'budget-vs-actual', params: ['fy'],
    render: (d) => <Card><Table exportName="budget-vs-actual" empty="No budgets entered for this year. Add them in Advanced → Budget Entry." cols={[{ key: 'head', label: 'Account head' }, { key: 'group', label: 'Group' }, N('budget', 'Budget'), N('actual', 'Actual'), N('variance', 'Variance'), { key: 'pct', label: '% used', num: true, render: (r) => (r.pct == null ? '—' : r.pct.toFixed(1) + '%') }]} rows={d.rows} foot={['Total', '', money(d.totals.budget), money(d.totals.actual), money(d.totals.actual - d.totals.budget), '']} /></Card>,
  },
  integrity: {
    title: 'Data Integrity Check', sub: 'Finds problems that make reports disagree.', api: 'integrity', params: [],
    render: (d) => (<>
      <div className="kpis"><Kpi label="Unbalanced vouchers" value={int(d.unbalanced.length)} tone={d.unbalanced.length ? 'out' : 'in'} /><Kpi label="Duplicate voucher numbers" value={int(d.duplicateNumbers.length)} tone={d.duplicateNumbers.length ? 'warn' : 'in'} /><Kpi label="Entries with unknown account" value={int(d.unknownAccounts.length)} tone={d.unknownAccounts.length ? 'out' : 'in'} /><Kpi label="Opening balances net (should be 0)" value={money(d.openingBalanceNet)} tone="warn" /></div>
      <Card title="Vouchers where Debit ≠ Credit"><Table rows={d.unbalanced} empty="All vouchers are balanced." cols={[{ key: 'date', label: 'Date' }, { key: 'voucher_no', label: 'Voucher', render: (r) => <Link href={`/vouchers/${r.id}`}>{r.voucher_no}</Link> }, { key: 'voucher_type', label: 'Type' }, { key: 'status', label: 'Status' }, N('dr', 'Debit'), N('cr', 'Credit'), N('diff', 'Difference')]} /></Card>
      <Card title="Duplicate voucher numbers"><Table rows={d.duplicateNumbers.map((r, i) => ({ ...r, id: i }))} empty="No duplicates." cols={[{ key: 'voucher_no', label: 'Voucher no.' }, { key: 'voucher_type', label: 'Type' }, { key: 'c', label: 'Times used', num: true, render: (r) => int(r.c) }]} /></Card>
      {d.unknownAccounts.length > 0 && <Card title="Account names used in vouchers but missing from Account Heads">{d.unknownAccounts.map((a) => <div key={a}>{a}</div>)}</Card>}
    </>),
  },
};

export default function ReportScreen({ slug }) {
  const R = REPORTS[slug];
  const { meta } = useMeta();
  const [fFrom, fTo] = fyRange(currentFYClient());
  const initial = { start_date: fFrom, end_date: fTo, as_of: today(), fy: currentFYClient(), kind: 'ar', head: '', control: '', sub: '', party: '', bankhead: '' };
  const [f, setF] = useState(initial);
  const [applied, setApplied] = useState(initial);
  useEffect(() => {
    const q = Object.fromEntries(new URLSearchParams(window.location.search));
    if (Object.keys(q).length) { setF((x) => ({ ...x, ...q })); setApplied((x) => ({ ...x, ...q })); }
  }, []);
  const ready = R && (R.need || []).every((k) => applied[k]);
  const params = {};
  if (R?.params.includes('range')) { params.start_date = applied.start_date; params.end_date = applied.end_date; }
  if (R?.params.includes('asof')) { params.as_of = applied.as_of; params.start_date = '1900-01-01'; params.end_date = applied.as_of; }
  if (R?.params.includes('fy')) params.fy = applied.fy;
  if (R?.params.includes('kind')) params.kind = applied.kind;
  for (const k of ['head', 'control', 'sub', 'party']) if (R?.params.includes(k)) params[k] = applied[k];
  if (R?.params.includes('bankhead') && applied.bankhead) params.head = applied.bankhead;
  const { data, error, loading } = useApi(ready ? `/api/reports/${R.api}` : null, params);
  if (!R) return <Err>Unknown report.</Err>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const period = R.params.includes('range') ? `${applied.start_date} to ${applied.end_date}` : R.params.includes('fy') ? applied.fy : R.params.includes('asof') ? `As at ${applied.as_of}` : '';

  return (
    <Page title={R.title} sub={R.sub}>
      {R.params.length > 0 && (
        <Card><form className="row noprint" onSubmit={(e) => { e.preventDefault(); setApplied({ ...f }); }}>
          {R.params.includes('range') && <><Input label="Start date" type="date" required cls="sm" value={f.start_date} onChange={set('start_date')} /><Input label="End date" type="date" required cls="sm" value={f.end_date} onChange={set('end_date')} /></>}
          {R.params.includes('asof') && <Input label="As at date" type="date" required cls="sm" value={f.as_of} onChange={set('as_of')} />}
          {R.params.includes('fy') && <FySelect value={f.fy} onChange={(v) => setF({ ...f, fy: v })} />}
          {R.params.includes('kind') && <Select label="Type" cls="sm" value={f.kind} onChange={set('kind')} options={[{ value: 'ar', label: 'Receivable (AR)' }, { value: 'ap', label: 'Payable (AP)' }]} />}
          {R.params.includes('head') && <HeadInput label="Account head" cls="wide" value={f.head} onChange={(v) => setF({ ...f, head: v })} />}
          {R.params.includes('bankhead') && <Select label="Bank account (blank = all)" blank="All bank accounts" cls="wide" value={f.bankhead} onChange={set('bankhead')} options={(meta?.heads || []).filter((h) => /bank/i.test(h.name)).map((h) => h.name)} />}
          {R.params.includes('control') && <Select label="Control account" blank="— select —" cls="wide" value={f.control} onChange={set('control')} options={(meta?.controls || []).map((c) => c.name)} />}
          {R.params.includes('sub') && <Select label="Subsidiary account" blank="— select —" cls="wide" value={f.sub} onChange={set('sub')} options={(meta?.subs || []).map((s) => s.name)} />}
          {R.params.includes('party') && <Field label="Party" cls="wide"><input list="parties-list" value={f.party} onChange={set('party')} autoComplete="off" /></Field>}
          <button className="btn">Show report</button>
        </form></Card>
      )}
      <Err>{error}</Err><Loading on={loading} />
      {R.need && !ready && <div className="empty">Choose {R.need.join(' / ')} and press “Show report”.</div>}
      {data && ready && (<div><div className="print-only"><DocHeader title={R.title} sub={period} /></div>{R.render(data)}</div>)}
    </Page>
  );
}
