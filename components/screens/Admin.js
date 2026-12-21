'use client';
import { useState } from 'react';
import { call, currentFYClient, money } from '@/lib/client';
import { useApi, useMeta, Page, Card, Err, Loading, Table, Pager, Select, Input, Field, FySelect, Modal, Badge, useToast } from '@/components/ui';

// ------------------------------------------------------------ Year-end closing
export function YearEnd() {
  const { data, error, loading, reload } = useApi('/api/year-end');
  const { meta } = useMeta();
  const [err, setErr] = useState('');
  const [, setMsg, toast] = useToast();
  async function close(fy) {
    const notes = prompt(`Close fiscal year ${fy}? All 12 months will be locked.\nOptional note:`, '');
    if (notes === null) return;
    try { await call('/api/year-end', { method: 'POST', body: { fiscal_year: fy, notes } }); setMsg(`${fy} closed`); reload(); } catch (e) { setErr(e.message); }
  }
  async function reopen(fy) {
    if (!confirm(`Reopen ${fy}? Its months will be unlocked.`)) return;
    try { await call(`/api/year-end?fy=${fy}`, { method: 'DELETE' }); setMsg(`${fy} reopened`); reload(); } catch (e) { setErr(e.message); }
  }
  const su = meta?.user?.type === 'super_admin';
  return (
    <Page title="Year-End Closing" sub="Closing a fiscal year locks all of its months. Only Super Admin can close or reopen.">
      <Err>{error || err}</Err><Loading on={loading && !data} />{toast}
      {data && <Card><Table rows={data.rows} cols={[
        { key: 'label', label: 'Fiscal year', render: (r) => `${r.value} (${r.label})` }, { key: 'pendingVouchers', label: 'Pending vouchers', num: true, render: (r) => r.pendingVouchers },
        { key: 'closed', label: 'Status', render: (r) => <Badge tone={r.closed ? 'ok' : r.ended ? 'warn' : ''}>{r.closed ? `closed ${String(r.closed_at || '').slice(0, 10)}` : r.ended ? 'ended — can be closed' : 'in progress'}</Badge> },
        { key: 'notes', label: 'Notes' },
        { key: 'a', label: '', render: (r) => su && (r.closed ? <button className="btn red sm" onClick={() => reopen(r.value)}>Reopen</button> : r.ended ? <button className="btn sm" onClick={() => close(r.value)}>Close year</button> : null) }]} /></Card>}
    </Page>
  );
}

// ------------------------------------------------------------ Period locking
export function PeriodLocking() {
  const [fy, setFy] = useState(currentFYClient());
  const { data, error, loading, reload } = useApi('/api/period-locking', { fy });
  const { meta } = useMeta();
  const [err, setErr] = useState('');
  async function toggle(m) {
    setErr('');
    try { await call('/api/period-locking', { method: 'PUT', body: { fiscal_year: fy, month: m.month, locked: !m.locked } }); reload(); } catch (e) { setErr(e.message); }
  }
  return (
    <Page title="Period Locking" sub="Locked months reject any new, edited or deleted vouchers." actions={<FySelect value={fy} onChange={setFy} label="" />}>
      <Err>{error || err}</Err><Loading on={loading && !data} />
      {data && <div className="kpis">{data.months.map((m) => (
        <div key={m.month} className={`kpi ${m.locked ? 'out' : 'in'}`}><span>{m.label}</span><b>{m.locked ? '🔒 Locked' : 'Open'}</b>
          {meta?.user?.canUpdate && <div style={{ marginTop: 8 }}><button className={`btn sm ${m.locked ? 'alt' : 'red'}`} onClick={() => toggle(m)}>{m.locked ? 'Unlock' : 'Lock'}</button></div>}</div>))}</div>}
    </Page>
  );
}

// ------------------------------------------------------------ Users
export function Users() {
  const { data, error, loading, reload } = useApi('/api/users');
  const [edit, setEdit] = useState(null);
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  const [, setMsg, toast] = useToast();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save(e) {
    e.preventDefault(); setErr('');
    try { await call(edit.id ? `/api/users/${edit.id}` : '/api/users', { method: edit.id ? 'PUT' : 'POST', body: f }); setEdit(null); setMsg('Saved'); reload(); } catch (e2) { setErr(e2.message); }
  }
  async function del(u) { if (!confirm(`Delete ${u.email}?`)) return; try { await call(`/api/users/${u.id}`, { method: 'DELETE' }); reload(); } catch (e) { setErr(e.message); } }
  return (
    <Page title="Users" sub="Super Admin: everything · Admin: create + edit · Employee: create only (vouchers need approval)." actions={<button className="btn" onClick={() => { setEdit({}); setF({ type: 'employee' }); setErr(''); }}>+ New user</button>}>
      <Err>{error || (!edit ? err : '')}</Err><Loading on={loading && !data} />{toast}
      {data && <Card><Table rows={data.rows} cols={[{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'type', label: 'Role', render: (u) => <Badge>{String(u.type).replace('_', ' ')}</Badge> },
        { key: 'a', label: '', render: (u) => <span className="row" style={{ margin: 0 }}><button className="btn alt sm" onClick={() => { setEdit(u); setF({ name: u.name, email: u.email, type: u.type }); setErr(''); }}>Edit</button><button className="btn red sm" onClick={() => del(u)}>Delete</button></span> }]} /></Card>}
      {edit && <Modal title={edit.id ? 'Edit user' : 'New user'} onClose={() => setEdit(null)}><Err>{err}</Err><form onSubmit={save}><div className="row">
        <Input label="Name" required value={f.name || ''} onChange={set('name')} /><Input label="Email" type="email" required value={f.email || ''} onChange={set('email')} />
        <Select label="Role" value={f.type || 'employee'} onChange={set('type')} options={['super_admin', 'admin', 'employee']} />
        <Input label={edit.id ? 'New password (leave blank to keep)' : 'Password (min 8)'} type="password" required={!edit.id} minLength={8} value={f.password || ''} onChange={set('password')} /></div>
        <button className="btn">Save user</button></form></Modal>}
    </Page>
  );
}

// ------------------------------------------------------------ Activity logs
export function ActivityLogs() {
  const [f, setF] = useState({ q: '', action: '', from: '', to: '' });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi('/api/activity-logs', { ...applied, page, limit: 50 });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Page title="Activity Logs">
      <Card><form className="row" onSubmit={(e) => { e.preventDefault(); setApplied(f); setPage(1); }}>
        <Input label="Search user / description" value={f.q} onChange={set('q')} />
        <Select label="Action" blank="All" cls="sm" value={f.action} onChange={set('action')} options={['login', 'create', 'update', 'delete', 'approve', 'reject', 'cancel', 'merge', 'lock', 'unlock', 'close_year', 'reopen_year', 'batch_import']} />
        <Input label="From" type="date" cls="sm" value={f.from} onChange={set('from')} /><Input label="To" type="date" cls="sm" value={f.to} onChange={set('to')} /><button className="btn">Filter</button></form></Card>
      <Err>{error}</Err><Loading on={loading && !data} />
      {data && <Card><Table exportName="activity-logs" rows={data.rows} cols={[{ key: 'created_at', label: 'Time', render: (r) => String(r.created_at).slice(0, 19) }, { key: 'user_name', label: 'User' }, { key: 'user_type', label: 'Role' }, { key: 'action', label: 'Action', render: (r) => <Badge>{r.action}</Badge> }, { key: 'description', label: 'Description' }, { key: 'ip_address', label: 'IP' }]} /><Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} /></Card>}
    </Page>
  );
}

// ------------------------------------------------------------ Batch import
export function BatchImport() {
  const [text, setText] = useState('');
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const parse = () => text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [voucher_date, voucher_type, debit, credit, amount, description, party, voucher_no] = l.split(',').map((x) => x.trim());
    return { voucher_date, voucher_type, debit, credit, amount, description, party, voucher_no };
  });
  async function run(dryRun) {
    setErr(''); setBusy(true); setRes(null);
    try { setRes(await call('/api/batch-import', { method: 'POST', body: { rows: parse(), dryRun } })); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Page title="Batch Import" sub="Create many simple vouchers (one debit account, one credit account) from pasted CSV lines.">
      <Card title="Format: date, type, debit account, credit account, amount, description, party, voucher no (optional)">
        <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} style={{ fontFamily: 'monospace' }} placeholder={'2026-07-05,Journal,Cash In Hand,Sales Income,12500,Counter sale,Rahim Traders\n2026-07-06,Payment Voucher,Office Expense,Cash In Hand,3000,Stationery'} />
        <p style={{ color: 'var(--mute)' }}>Types: Journal, Receipt Voucher, Payment Voucher, Advanced Payment, Adjustment. Account names must match Account Heads exactly. “Test only” checks every row without saving.</p>
        <div className="row"><button className="btn alt" disabled={busy || !text.trim()} onClick={() => run(true)}>Test only</button><button className="btn" disabled={busy || !text.trim()} onClick={() => run(false)}>Import</button></div>
      </Card>
      <Err>{err}</Err>
      {res && <Card title={`${res.imported} ok · ${res.failed} failed`}><Table rows={res.results.map((r) => ({ ...r, id: r.row }))} cols={[{ key: 'row', label: 'Row' }, { key: 'ok', label: 'Result', render: (r) => <Badge tone={r.ok ? 'ok' : 'bad'}>{r.ok ? 'ok' : 'failed'}</Badge> }, { key: 'voucher_no', label: 'Voucher' }, { key: 'error', label: 'Problem' }]} /></Card>}
    </Page>
  );
}

// ------------------------------------------------------------ Profile
export function Profile() {
  const { meta } = useMeta();
  const [f, setF] = useState({ current: '', password: '', again: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  async function submit(e) {
    e.preventDefault(); setErr(''); setMsg('');
    if (f.password !== f.again) return setErr('The new passwords do not match');
    try { await call('/api/auth/password', { method: 'POST', body: { current: f.current, password: f.password } }); setMsg('Password changed'); setF({ current: '', password: '', again: '' }); } catch (e2) { setErr(e2.message); }
  }
  const u = meta?.user;
  return (
    <Page title="My Profile">
      {u && <Card><p><b>{u.name}</b> · {u.email} · <Badge>{String(u.type).replace('_', ' ')}</Badge></p></Card>}
      <Card title="Change password"><Err>{err}</Err>{msg && <div className="okmsg">{msg}</div>}
        <form onSubmit={submit} style={{ maxWidth: 420 }}><div className="grid">
          <Input label="Current password" type="password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
          <Input label="New password (min 8)" type="password" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <Input label="Repeat new password" type="password" required value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} />
          <button className="btn">Change password</button></div></form></Card>
    </Page>
  );
}


// ------------------------------------------------------------ System status
export function SystemStatus() {
  const { data, error, loading, reload } = useApi('/api/status');
  const get = (t) => data?.tables.find((x) => x.name === t)?.count;
  const warns = [];
  if (data) {
    if (data.tables.some((t) => t.count === null)) warns.push('Some tables are missing. Run: npm run db:migrate');
    if (get('vouchers') === 0 || get('ac_head') === 0) warns.push('The database has no accounting data yet. Run the import: npm run db:import -- yourdump.sql --truncate');
    if (data.voucherRange.to && data.voucherRange.to < data.serverDate.slice(0, 4) + '-01-01') warns.push(`Your newest voucher is dated ${data.voucherRange.to}. Reports open on the fiscal year that has data (${data.defaultFY}); choose another year from the fiscal-year box.`);
  }
  return (
    <Page title="System Status" sub="What is in the database right now." actions={<button className="btn alt" onClick={reload}>Refresh</button>}>
      <Err>{error}</Err><Loading on={loading && !data} />
      {warns.map((w) => <div key={w} className="err">{w}</div>)}
      {data && <>
        <Card title="Records per table"><Table rows={data.tables.map((t) => ({ ...t, id: t.name }))} cols={[{ key: 'name', label: 'Table' }, { key: 'count', label: 'Rows', num: true, render: (r) => (r.count === null ? 'MISSING' : r.count.toLocaleString('en-IN')) }]} /></Card>
        <Card title="Vouchers by fiscal year"><Table rows={Object.entries(data.fyCounts).map(([fy, c]) => ({ id: fy, fy, c }))} empty="No vouchers." cols={[{ key: 'fy', label: 'Fiscal year' }, { key: 'c', label: 'Vouchers', num: true, render: (r) => r.c.toLocaleString('en-IN') }]} />
          <p style={{ color: 'var(--mute)' }}>Oldest voucher: {data.voucherRange.from || '—'} · Newest voucher: {data.voucherRange.to || '—'} · Default year: {data.defaultFY} · Server date: {data.serverDate}</p></Card>
        <Card title="Voucher status"><Table rows={data.statuses.map((s) => ({ ...s, id: s.status }))} cols={[{ key: 'status', label: 'Status' }, { key: 'count', label: 'Vouchers', num: true, render: (r) => r.count.toLocaleString('en-IN') }]} /></Card>
      </>}
    </Page>
  );
}
