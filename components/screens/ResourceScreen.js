'use client';
import { useState } from 'react';
import { call, currentFYClient } from '@/lib/client';
import { CONFIGS } from '@/components/resourceConfigs';
import { useApi, useMeta, Page, Card, Err, Loading, Table, Pager, Select, Input, Field, Modal, useToast } from '@/components/ui';

export function optionsFor(spec, meta) {
  if (spec.options) return spec.options;
  const m = meta || {};
  switch (spec.from) {
    case 'subs': return (m.subs || []).map((s) => ({ value: s.id, label: `${s.name} (${s.grp})` }));
    case 'controls': return (m.controls || []).map((c) => ({ value: c.id, label: `${c.name} — ${c.subsidiary}` }));
    case 'heads': return (m.heads || []).map((h) => ({ value: h.id, label: h.name }));
    case 'fy': return (m.fiscalYears || []).map((f) => ({ value: f.value, label: f.label }));
    case 'categories': return (m.assetCategories || []).map((c) => ({ value: c.id, label: c.name }));
    case 'books': return (m.chequeBooks || []).map((b) => ({ value: b.id, label: `${b.bank_name} ${b.account_no}${b.book_no ? ' / ' + b.book_no : ''}` }));
    default: return [];
  }
}

export function FieldInput({ spec, value, onChange, meta }) {
  const common = { label: spec.label, cls: spec.cls };
  if (spec.type === 'select') return <Select {...common} blank="— select —" value={value ?? ''} onChange={(e) => onChange(e.target.value)} options={optionsFor(spec, meta)} required={spec.required} />;
  if (spec.type === 'textarea') return <Field {...common}><textarea rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>;
  if (spec.type === 'checkbox') return <Field {...common}><input type="checkbox" style={{ width: 'auto' }} checked={!!value} onChange={(e) => onChange(e.target.checked)} /></Field>;
  return <Input {...common} type={spec.type || 'text'} step={spec.type === 'number' ? 'any' : undefined} required={spec.required} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}

// Generic list + add/edit modal + delete for a REST resource.
export default function ResourceScreen({ cfg: cfgProp, slug, rowActions, headerActions, extra }) {
  const cfg = cfgProp || CONFIGS[slug];
  const { meta, reload: reloadMeta } = useMeta();
  const [q, setQ] = useState('');
  const [aq, setAq] = useState('');
  const [page, setPage] = useState(1);
  const [flt, setFlt] = useState(() => Object.fromEntries(Object.entries(cfg.defaultFilters || {}).map(([k, v]) => [k, v === 'CURRENT_FY' ? currentFYClient() : v])));
  const { data, error, loading, reload } = useApi(`/api/r/${cfg.resource}`, { q: aq, page, limit: 25, ...flt });
  const [edit, setEdit] = useState(null); // null | {} (new) | row
  const [form, setForm] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [, setMsg, toast] = useToast();
  const user = meta?.user;

  const openNew = () => { setForm({ ...(cfg.defaults || {}) }); setEdit({}); setErr(''); };
  const openEdit = (r) => { const f = {}; cfg.fields.forEach((s) => { f[s.key] = r[s.key]; }); setForm(f); setEdit(r); setErr(''); };

  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      await call(edit.id ? `/api/r/${cfg.resource}/${edit.id}` : `/api/r/${cfg.resource}`, { method: edit.id ? 'PUT' : 'POST', body: form });
      setEdit(null); setMsg('Saved'); reload(); if (cfg.meta) reloadMeta();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }
  async function del(r) {
    if (!confirm('Delete this record?')) return;
    try { await call(`/api/r/${cfg.resource}/${r.id}`, { method: 'DELETE' }); setMsg('Deleted'); reload(); if (cfg.meta) reloadMeta(); } catch (e) { setErr(e.message); }
  }

  const cols = [...cfg.columns, {
    key: '_a', label: '', render: (r) => (
      <span className="row" style={{ margin: 0, flexWrap: 'nowrap' }}>
        {rowActions?.(r, reload)}
        {user?.canUpdate && !cfg.readOnly && <button className="btn alt sm" onClick={() => openEdit(r)}>Edit</button>}
        {user?.canDelete && !cfg.readOnly && <button className="btn red sm" onClick={() => del(r)}>Delete</button>}
      </span>),
  }];

  return (
    <Page title={cfg.title} sub={cfg.sub} actions={<>{headerActions}{!cfg.readOnly && !cfg.noCreate && (user?.canUpdate || !cfg.adminCreate) && <button className="btn" onClick={openNew}>+ Add new</button>}</>}>
      <Card>
        <form className="row" onSubmit={(e) => { e.preventDefault(); setAq(q); setPage(1); }}>
          <Input label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          {(cfg.filters || []).map((f) => <Select key={f.key} label={f.label} blank="All" cls="sm" value={flt[f.key] ?? ''} onChange={(e) => { setFlt({ ...flt, [f.key]: e.target.value }); setPage(1); }} options={optionsFor(f, meta)} />)}
          <button className="btn">Search</button>
        </form>
      </Card>
      <Err>{error || (!edit ? err : '')}</Err><Loading on={loading && !data} />{toast}{extra}
      {data && <Card><Table cols={cols} rows={data.rows} exportName={cfg.resource} /><Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} /></Card>}
      {edit && (
        <Modal title={edit.id ? `Edit ${cfg.title}` : `New — ${cfg.title}`} onClose={() => setEdit(null)}>
          <Err>{err}</Err>
          <form onSubmit={save}>
            <div className="row">{cfg.fields.map((s) => <FieldInput key={s.key} spec={s} value={form[s.key]} meta={meta} onChange={(v) => setForm({ ...form, [s.key]: v })} />)}</div>
            <div className="row"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="btn alt" onClick={() => setEdit(null)}>Cancel</button></div>
          </form>
        </Modal>
      )}
    </Page>
  );
}
