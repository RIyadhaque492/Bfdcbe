'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApi, useMeta, Page, Card, Kpi, Err, Loading, Table, FySelect, Badge, statusTone } from '@/components/ui';
import { money, int, currentFYClient } from '@/lib/client';

export default function Dashboard() {
  const { meta } = useMeta();
  const [fy, setFy] = useState(currentFYClient());
  const { data: d, error, loading } = useApi('/api/dashboard', { fy });
  const max = d ? Math.max(1, ...d.chart.income, ...d.chart.expense) : 1;
  const topMax = d?.topAccounts?.[0]?.total || 1;
  const net = d ? d.incomeTotal - d.expenseTotal : 0;

  return (
    <Page title="BFDC Accounting Dashboard" sub={`Fiscal Year ${fy.replace('-20', '-')} (July - June) financial summary`}
      actions={<><FySelect value={fy} onChange={setFy} label="" /><Link className="btn" href="/vouchers/new">+ New Voucher Entry</Link></>}>
      <Err>{error}</Err><Loading on={loading && !d} />
      {d && d.fiscalVoucherCount === 0 && Object.keys(meta?.fyCounts || {}).length > 0 && (() => {
        const years = Object.keys(meta.fyCounts).sort(); const last = years[years.length - 1];
        return <div className="err">No vouchers in fiscal year {fy}. Your data is in: {years.map((y) => `${y} (${meta.fyCounts[y].toLocaleString('en-IN')})`).join(', ')}. <button className="btn sm" onClick={() => setFy(last)}>Show {last}</button></div>;
      })()}
      {d && (<>
        <div className="kpis">
          <Kpi label="FY Vouchers" value={int(d.fiscalVoucherCount)} />
          <Kpi label="Total Income (CR)" value={'৳ ' + money(d.incomeTotal)} tone="in" />
          <Kpi label="Total Expense (DR)" value={'৳ ' + money(d.expenseTotal)} tone="out" />
          <Kpi label={net >= 0 ? 'Net Position (surplus)' : 'Net Position (deficit)'} value={'৳ ' + money(net)} tone="warn" />
          <Kpi label="Collection Entries" value={`${int(d.collectionCount)} · ৳ ${money(d.collectionTotal)}`} />
          <Kpi label="Journal Vouchers" value={int(d.journalCount)} />
          <Kpi label="Receipt Vouchers" value={int(d.receiptCount)} tone="in" />
          <Kpi label="Payment Vouchers" value={int(d.paymentCount)} tone="out" />
          <Kpi label="Pending Vouchers" value={int(d.pendingCount)} tone="warn" />
        </div>
        <div className="grid g2">
          <Card title="Monthly Income vs Expense">
            <div className="bars">{d.chart.months.map((m, i) => (
              <div key={m} title={`${m}: income ${money(d.chart.income[i])} / expense ${money(d.chart.expense[i])}`}>
                <div className="pair"><i style={{ height: `${(d.chart.income[i] / max) * 100}%`, background: 'var(--in)' }} /><i style={{ height: `${(d.chart.expense[i] / max) * 100}%`, background: 'var(--out)' }} /></div><small>{m}</small>
              </div>))}</div>
            <p style={{ color: 'var(--mute)', fontSize: 12, margin: '6px 0 0' }}><b style={{ color: 'var(--in)' }}>■</b> Income (CR) &nbsp; <b style={{ color: 'var(--out)' }}>■</b> Expense (DR)</p>
          </Card>
          <Card title="Top Account Heads by Volume">
            {d.topAccounts.map((t) => <div className="hb" key={t.name}>{t.name} — <b>{money(t.total)}</b><div><i style={{ width: `${(t.total / topMax) * 100}%` }} /></div></div>)}
            {!d.topAccounts.length && <div className="empty">No data for this year.</div>}
          </Card>
        </div>
        <Card title="Voucher Type Mix">
          {d.voucherTypes.map((t) => <span key={t.type} style={{ marginRight: 16 }}><Badge>{t.type}</Badge> <b>{int(t.count)}</b></span>)}
        </Card>
        <Card title="Recent Voucher Registers">
          <Table cols={[
            { key: 'voucher_no', label: 'Voucher No', render: (r) => <Link href={`/vouchers/${r.id}`}>{r.voucher_no}</Link> },
            { key: 'voucher_type', label: 'Type' }, { key: 'date', label: 'Date' }, { key: 'description', label: 'Description' },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
            { key: 'approval_status', label: 'Approval', render: (r) => <Badge tone={statusTone(r.approval_status)}>{r.approval_status}</Badge> },
          ]} rows={d.recent} />
        </Card>
      </>)}
    </Page>
  );
}
