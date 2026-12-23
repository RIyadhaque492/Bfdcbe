// Converts an export of the OLD BFDC database (tables voucher_entry, collection_entry, control_ac with
// subsidiary_account_name, ac_head with a control-account CODE ...) into rows for the new tables.
// In the old structure the debit / credit lines of a voucher are JSON text in dr_amount / cr_amount.
export const isLegacy = (t) => !!t.voucher_entry && !t.vouchers;

const num = (v) => { const x = Number(String(v ?? '').replace(/,/g, '').trim()); return Number.isFinite(x) ? x : 0; };
const d10 = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) && !s.startsWith('0000') ? s.slice(0, 10) : null);
const parseLines = (json) => { try { const a = JSON.parse(json || '[]'); return Array.isArray(a) ? a : null; } catch { return null; } };
const obj = (tab) => (r) => Object.fromEntries(tab.cols.map((c, i) => [c, r[i]]));
const mk = (cols, rows) => ({ cols, rows });
const roleOf = (t) => (/super/i.test(t || '') ? 'super_admin' : /admin/i.test(t || '') ? 'admin' : 'employee');

export function convertLegacy(t) {
  const out = {}, rep = { notes: [], badJson: 0, unknownAccounts: new Set(), unbalanced: [], skipped: {} };
  const skip = (k) => { rep.skipped[k] = (rep.skipped[k] || 0) + 1; };

  // ---- chart of accounts
  const subs = t.subsidiary_ac.rows.map(obj(t.subsidiary_ac));
  out.subsidiary_ac = mk(['id', 'account_id', 'accounts_group', 'account_name', 'created_at', 'updated_at'], subs.map((s) => [s.id, s.account_id, s.accounts_group, s.account_name, s.created_at, s.updated_at]));
  const subId = new Map(subs.map((s) => [s.account_name, s.id]));

  const ctls = t.control_ac.rows.map(obj(t.control_ac));
  const ctlRows = [];
  for (const c of ctls) {
    const sid = subId.get(c.subsidiary_account_name);
    if (!sid) { skip('control_ac (subsidiary not found)'); continue; }
    ctlRows.push([c.id, c.account_id, sid, c.accounts_group, c.account_name, c.created_at, c.updated_at]);
  }
  out.control_ac = mk(['id', 'account_id', 'subsidiary_ac_id', 'accounts_group', 'account_name', 'created_at', 'updated_at'], ctlRows);
  const ctlByCode = new Map();
  for (const c of ctls) if (!ctlByCode.has(c.account_id)) ctlByCode.set(c.account_id, c.id);

  const heads = t.ac_head.rows.map(obj(t.ac_head));
  const headRows = [], headNames = new Set();
  for (const h of heads) {
    const cid = ctlByCode.get(h.control_ac_id);
    if (!cid) { skip('ac_head (control account not found)'); continue; }
    headNames.add(h.ac_head_name_eng);
    headRows.push([h.id, h.ac_head_id, cid, h.ac_head_name_eng, h.ac_head_name_ben, num(h.opening_balance), h.opening_balance_type, d10(h.initialization_date), h.is_status, h.created_at, h.updated_at]);
  }
  out.ac_head = mk(['id', 'ac_head_id', 'control_ac_id', 'ac_head_name_eng', 'ac_head_name_ben', 'opening_balance', 'opening_balance_type', 'initialization_date', 'is_status', 'created_at', 'updated_at'], headRows);

  // ---- parties and users
  const parties = t.party.rows.map(obj(t.party));
  out.party = mk(['id', 'name', 'email', 'contact_person', 'contact_number', 'vat_number', 'party_type', 'address', 'opening_balance_date', 'opening_balance_type', 'opening_balance', 'description', 'created_at', 'updated_at'],
    parties.map((p) => [p.id, p.name, p.email, p.contact_person, p.contact_number, p.vat_number, p.party_type, p.address, d10(p.opening_balance_date), p.opening_balance_type, num(p.opening_balance), p.description, p.created_at, p.updated_at]));
  if (t.office_chief?.rows.length) out.office_chief = t.office_chief;
  const users = t.users.rows.map(obj(t.users));
  out.users = mk(['id', 'name', 'email', 'email_verified_at', 'type', 'password', 'remember_token', 'created_at', 'updated_at'],
    users.map((u) => [u.id, u.name, u.email, u.email_verified_at, roleOf(u.type), u.password, u.remember_token, u.created_at, u.updated_at]));

  // ---- vouchers + their lines
  const V = [], E = [];
  let eid = 0;
  for (const v of t.voucher_entry.rows.map(obj(t.voucher_entry))) {
    const dr = parseLines(v.dr_amount), cr = parseLines(v.cr_amount);
    if (!dr || !cr) { rep.badJson++; skip('voucher_entry (unreadable lines)'); continue; }
    const date = d10(v.voucher_date);
    if (!date) { skip('voucher_entry (no date)'); continue; }
    V.push([v.id, v.voucher_type, v.voucher_no, +date.slice(0, 4), date, v.type || 'Cash', v.type_cheque, d10(v.type_date), v.description, v.party, num(v.vat), num(v.tax), v.status, 'approved', v.created_at, v.updated_at]);
    let sd = 0, sc = 0;
    for (const [list, dir] of [[dr, 'dr'], [cr, 'cr']]) for (const l of list) {
      const a = num(l.amount); if (!l.name) continue;
      if (!headNames.has(l.name)) rep.unknownAccounts.add(l.name);
      E.push([++eid, v.id, l.name, dir, a]); if (dir === 'dr') sd += a; else sc += a;
    }
    if (Math.abs(sd - sc) > 0.005) rep.unbalanced.push(`${v.voucher_no} (${Math.round((sd - sc) * 100) / 100})`);
  }
  out.vouchers = mk(['id', 'voucher_type', 'voucher_no', 'fiscal_year', 'voucher_date', 'pay_method', 'pay_cheque_no', 'pay_date', 'description', 'party', 'vat', 'tax', 'status', 'approval_status', 'created_at', 'updated_at'], V);
  out.voucher_entries = mk(['id', 'voucher_id', 'account_name', 'cr_dr', 'amount'], E);

  // ---- collections + their lines
  const C = [], CE = [];
  let ceid = 0;
  for (const c of t.collection_entry.rows.map(obj(t.collection_entry))) {
    const dr = parseLines(c.dr_amount), cr = parseLines(c.cr_amount);
    if (!dr || !cr) { rep.badJson++; skip('collection_entry (unreadable lines)'); continue; }
    const date = d10(c.collection_date); if (!date) { skip('collection_entry (no date)'); continue; }
    C.push([c.id, date, c.bill_section, c.customer_name, c.collection_type, c.type_name, c.type_cheque, d10(c.type_date), num(c.collection_amount), c.description, c.status, c.created_at, c.updated_at]);
    for (const [list, dir] of [[dr, 'dr'], [cr, 'cr']]) for (const l of list) { if (l.name) CE.push([++ceid, c.id, l.name, dir, num(l.amount)]); }
  }
  out.collections = mk(['id', 'collection_date', 'bill_section', 'customer_name', 'collection_type', 'type_name', 'type_cheque', 'type_date', 'collection_amount', 'description', 'status', 'created_at', 'updated_at'], C);
  out.collection_entries = mk(['id', 'collection_id', 'account_name', 'cr_dr', 'amount'], CE);

  rep.notes.push('daily_data, daily_opening_balance and migrations are not imported: the website calculates balances itself.');
  return { tables: out, report: rep };
}
