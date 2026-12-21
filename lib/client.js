export async function call(path, { method = 'GET', body, params } = {}) {
  let url = path;
  if (params) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    if (qs) url += (url.includes('?') ? '&' : '?') + qs;
  }
  const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch {}
  if (res.status === 401 && typeof window !== 'undefined') { window.location.href = '/login'; throw new Error('Session expired'); }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

const nf = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (v) => (v === null || v === undefined || v === '' ? '' : nf.format(Number(v)));
export const moneyOrBlank = (v) => (Number(v) ? nf.format(Number(v)) : '');
export const int = (v) => new Intl.NumberFormat('en-IN').format(Number(v || 0));
export const today = () => new Date().toISOString().slice(0, 10);
let DEFAULT_FY = null;
export const setDefaultFY = (v) => { if (v) DEFAULT_FY = v; };
export function currentFYClient() {
  if (DEFAULT_FY) return DEFAULT_FY;
  const d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1;
  return m >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
export function fyRange(fy) { const [a, b] = fy.split('-'); return [`${a}-07-01`, `${b}-06-30`]; }
export function toCSV(cols, rows) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(c.csv ? c.csv(r) : r[c.key])).join(','))].join('\n');
}
export function download(name, text) {
  const url = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}
