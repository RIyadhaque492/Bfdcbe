'use client';
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { call, money, toCSV, download } from '@/lib/client';

// ---------- meta (dropdown data) ----------
export const MetaCtx = createContext({ meta: null, reload: () => {} });
export const useMeta = () => useContext(MetaCtx);

// ---------- toast ----------
export function useToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3500); return () => clearTimeout(t); }, [msg]);
  return [msg, setMsg, msg ? <div className="toast" role="status">{msg}</div> : null];
}

// ---------- data hook ----------
export function useApi(path, params, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const key = JSON.stringify(params || {});
  const load = useCallback(() => {
    if (!path) { setState({ data: null, error: '', loading: false }); return; }
    setState((s) => ({ ...s, loading: true, error: '' }));
    call(path, { params }).then((data) => setState({ data, error: '', loading: false })).catch((e) => setState({ data: null, error: e.message, loading: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key]);
  useEffect(() => { load(); }, [load, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: load };
}

// ---------- layout bits ----------
export const Page = ({ title, sub, actions, children }) => (
  <div>
    <div className="head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="row noprint" style={{ margin: 0 }}>{actions}</div></div>
    {children}
  </div>
);
export const Card = ({ title, children, style }) => <div className="card" style={style}>{title && <h2>{title}</h2>}{children}</div>;
export const Err = ({ children }) => (children ? <div className="err">{children}</div> : null);
export const Loading = ({ on }) => (on ? <div className="empty">Loading…</div> : null);
export const Kpi = ({ label, value, tone }) => <div className={`kpi ${tone || ''}`}><span>{label}</span><b>{value}</b></div>;
export const Badge = ({ children, tone }) => <span className={`tag ${tone || ''}`}>{children}</span>;
export const statusTone = (s) => (['Done', 'approved', 'paid', 'settled', 'cleared', 'active', 'done'].includes(s) ? 'ok' : ['Cancelled', 'rejected', 'overdue', 'cancelled'].includes(s) ? 'bad' : 'warn');

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="box" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}><h2 style={{ margin: 0 }}>{title}</h2><button className="btn alt sm" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>
  );
}

// ---------- form fields ----------
export const Field = ({ label, children, cls }) => <label className={cls}>{label}{children}</label>;
export function Input({ label, cls, ...p }) { return <Field label={label} cls={cls}><input {...p} /></Field>; }
export function Select({ label, cls, options, blank, ...p }) {
  return (
    <Field label={label} cls={cls}>
      <select {...p}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => (typeof o === 'object' ? <option key={o.value} value={o.value}>{o.label}</option> : <option key={o} value={o}>{o}</option>))}
      </select>
    </Field>
  );
}
export function FySelect({ value, onChange, label = 'Fiscal year' }) {
  const { meta } = useMeta();
  return <Select label={label} cls="sm" value={value} onChange={(e) => onChange(e.target.value)} options={(meta?.fiscalYears || []).map((f) => ({ value: f.value, label: f.label + (meta?.fyCounts?.[f.value] ? ` (${meta.fyCounts[f.value].toLocaleString('en-IN')} vouchers)` : '') }))} />;
}
export function HeadInput({ value, onChange, label, cls, listId = 'heads-list', ...p }) {
  return <Field label={label} cls={cls}><input list={listId} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Type to search account…" autoComplete="off" {...p} /></Field>;
}
export function HeadList() {
  const { meta } = useMeta();
  return (
    <>
      <datalist id="heads-list">{(meta?.heads || []).filter((h) => h.status !== 'inactive').map((h) => <option key={h.id} value={h.name}>{h.control}</option>)}</datalist>
      <datalist id="parties-list">{(meta?.parties || []).map((p) => <option key={p.id} value={p.name} />)}</datalist>
    </>
  );
}

// ---------- table ----------
// cols: [{ key, label, num, render(row), csv(row), className }]   foot: array aligned with cols (strings)
export function Table({ cols, rows, foot, exportName, empty = 'No records found.', onRow }) {
  const exp = () => download(`${exportName}.csv`, toCSV(cols, rows || []));
  return (
    <div>
      {exportName && rows?.length > 0 && <div className="noprint" style={{ textAlign: 'right', marginBottom: 6 }}><button className="btn alt sm" onClick={exp}>Export CSV</button> <button className="btn alt sm" onClick={() => window.print()}>Print / PDF</button></div>}
      <div className="tw">
        <table>
          <thead><tr>{cols.map((c) => <th key={c.key || c.label} className={c.num ? 'n' : ''}>{c.label}</th>)}</tr></thead>
          <tbody>
            {rows?.length ? rows.map((r, i) => (
              <tr key={r.id ?? i} onClick={onRow ? () => onRow(r) : undefined} style={onRow ? { cursor: 'pointer' } : undefined}>
                {cols.map((c) => <td key={c.key || c.label} className={c.num ? 'n' : ''}>{c.render ? c.render(r, i) : c.num ? money(r[c.key]) : r[c.key]}</td>)}
              </tr>
            )) : <tr><td colSpan={cols.length} className="empty">{empty}</td></tr>}
          </tbody>
          {foot && rows?.length > 0 && <tfoot><tr>{foot.map((f, i) => <td key={i} className={cols[i]?.num ? 'n' : ''}>{f}</td>)}</tr></tfoot>}
        </table>
      </div>
    </div>
  );
}

export function Pager({ page, limit, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="pager noprint">
      <span>{total} records</span>
      <button className="btn alt sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
      <span>Page {page} / {pages}</span>
      <button className="btn alt sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

// ---------- document header used on print outs ----------
export const DocHeader = ({ title, sub }) => (
  <div className="hdr"><b style={{ fontSize: 16 }}>Bangladesh Fisheries Development Corporation</b><div>{title}</div>{sub && <div style={{ color: 'var(--mute)' }}>{sub}</div>}</div>
);
