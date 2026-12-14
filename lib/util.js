export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const n = (v) => Number(v ?? 0);
export const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
export const nowTs = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// Fiscal year runs 1 July - 30 June, written "2025-2026"
export function currentFY(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth() + 1;
  return m >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
export function fyOfDate(s) {
  const y = +s.slice(0, 4), m = +s.slice(5, 7);
  return m >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
export function fyBounds(fy) {
  const [a, b] = fy.split('-').map(Number);
  return [`${a}-07-01`, `${b}-06-30`];
}
export function fiscalYearList(start = 2023, now = new Date()) {
  const out = [];
  const cur = +currentFY(now).slice(0, 4);
  for (let y = start; y <= cur; y++) out.push({ value: `${y}-${y + 1}`, label: `July ${y} - June ${y + 1}` });
  return out;
}
export function addDays(s, days) {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function requireDates(from, to) {
  if (!isDate(from) || !isDate(to)) throw new HttpError(422, 'start_date and end_date (YYYY-MM-DD) are required');
  if (to < from) throw new HttpError(422, 'end_date must be on or after start_date');
}
