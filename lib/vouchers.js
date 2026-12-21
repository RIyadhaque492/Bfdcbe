// Voucher / collection business rules (ported from VoucherController, CollectionController, BaseAccountingController).
import { HttpError, n, round2, nowTs, isDate, fyOfDate } from '@/lib/util';

export const PREFIX = { Journal: 'j', 'Advanced Payment': 'a', 'Payment Voucher': 'p', 'Receipt Voucher': 'r', Adjustment: 'adj' };
export const VOUCHER_TYPES = Object.keys(PREFIX);

// ----- period locking -----
export async function isDateLocked(run, date) {
  const m = +date.slice(5, 7);
  const rows = await run(`SELECT 1 AS x FROM period_lockings WHERE fiscal_year = $1 AND month = $2 AND is_locked LIMIT 1`, [fyOfDate(date), m]);
  return rows.length > 0;
}
export async function assertUnlocked(run, date) {
  if (date && (await isDateLocked(run, date))) throw new HttpError(403, 'This period is locked. Cannot modify transactions in a locked month.');
}

// ----- running opening balances (kept for compatibility with the old system) -----
async function bumpOpening(run, date, name, delta) {
  const ts = nowTs();
  const row = (await run(`SELECT id, balance FROM opening_balances WHERE balance_date = $1 AND ac_head_name = $2 LIMIT 1`, [date, name]))[0];
  if (row) await run(`UPDATE opening_balances SET balance = $1, updated_at = $2 WHERE id = $3`, [round2(n(row.balance) + delta), ts, row.id]);
  else await run(`INSERT INTO opening_balances (balance_date, ac_head_name, balance, created_at, updated_at) VALUES ($1,$2,$3,$4,$4)`, [date, name, round2(delta), ts]);
}
async function applyOpening(run, date, dr, cr, sign = 1) {
  for (const e of dr) await bumpOpening(run, date, e.name, sign * n(e.amount));
  for (const e of cr) await bumpOpening(run, date, e.name, -sign * n(e.amount));
}

// ----- validation -----
export async function cleanEntries(run, list, label) {
  if (!Array.isArray(list) || !list.length) throw new HttpError(422, `${label} entries are required.`);
  const out = list.map((e) => ({ name: String(e.name || '').trim(), amount: round2(e.amount) }));
  for (const e of out) if (!e.name || !(e.amount > 0)) throw new HttpError(422, `All ${label} entries must have an account and a positive amount.`);
  const names = [...new Set(out.map((e) => e.name))];
  const ph = names.map((_, i) => `$${i + 1}`).join(',');
  const found = await run(`SELECT ac_head_name_eng AS name FROM ac_head WHERE ac_head_name_eng IN (${ph})`, names);
  const ok = new Set(found.map((f) => f.name));
  const bad = names.filter((x) => !ok.has(x));
  if (bad.length) throw new HttpError(422, `Unknown account head: ${bad.join(', ')}`);
  return out;
}
const sumOf = (l) => round2(l.reduce((s, e) => s + n(e.amount), 0));

export async function nextVoucherNumber(run, prefix) {
  const rows = await run(`SELECT voucher_no FROM vouchers WHERE voucher_no LIKE $1`, [`${prefix}_%`]);
  let max = 0;
  const re = new RegExp(`^${prefix}_(\\d+)$`);
  for (const r of rows) { const m = re.exec(r.voucher_no || ''); if (m && +m[1] > max) max = +m[1]; }
  return max + 1;
}

async function insertEntries(run, id, dr, cr) {
  for (const e of dr) await run(`INSERT INTO voucher_entries (voucher_id, account_name, cr_dr, amount) VALUES ($1,$2,'dr',$3)`, [id, e.name, e.amount]);
  for (const e of cr) await run(`INSERT INTO voucher_entries (voucher_id, account_name, cr_dr, amount) VALUES ($1,$2,'cr',$3)`, [id, e.name, e.amount]);
}

// ----- create / update / delete -----
export async function createVoucher(run, d, user) {
  const type = d.voucher_type;
  const prefix = PREFIX[type];
  if (!prefix) throw new HttpError(422, 'Unknown voucher type');
  if (!isDate(d.voucher_date)) throw new HttpError(422, 'voucher_date is required');
  await assertUnlocked(run, d.voucher_date);
  const dr = await cleanEntries(run, d.dr, 'DR');
  const cr = await cleanEntries(run, d.cr, 'CR');
  if (sumOf(dr) !== sumOf(cr)) throw new HttpError(422, `DR (${sumOf(dr)}) and CR (${sumOf(cr)}) amounts must be equal.`);
  const num = d.voucher_no ? String(d.voucher_no).trim() : String(await nextVoucherNumber(run, prefix));
  if (!/^\d+(\.\d+)?$/.test(num)) throw new HttpError(422, 'Voucher number must be numeric (e.g. 125 or 125.1)');
  const voucherNo = `${prefix}_${num}`;
  const dup = await run(`SELECT 1 AS x FROM vouchers WHERE voucher_no = $1 AND voucher_type = $2 LIMIT 1`, [voucherNo, type]);
  if (dup.length) throw new HttpError(409, `Voucher ${voucherNo} already exists`);
  const ts = nowTs();
  const approval = user?.type === 'employee' ? 'pending' : 'approved';
  const ins = await run(
    `INSERT INTO vouchers (voucher_type, voucher_no, fiscal_year, voucher_date, pay_method, pay_cheque_no, pay_date, description, party, vat, tax, status, approval_status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Pending',$12,$13,$13) RETURNING id`,
    [type, voucherNo, +d.voucher_date.slice(0, 4), d.voucher_date, d.pay_method || 'Cash', d.pay_cheque_no || null, d.pay_date || null,
     d.description || null, d.party || null, n(d.vat), n(d.tax), approval, ts]
  );
  const id = ins[0].id;
  await insertEntries(run, id, dr, cr);
  await applyOpening(run, d.voucher_date, dr, cr, 1);
  return { id, voucher_no: voucherNo, total: sumOf(dr) };
}

export async function getVoucher(run, id) {
  const v = (await run(
    `SELECT id, voucher_type, voucher_no, fiscal_year, CAST(voucher_date AS text) AS voucher_date, pay_method, pay_cheque_no, CAST(pay_date AS text) AS pay_date,
            description, party, vat, tax, status, approval_status FROM vouchers WHERE id = $1`, [id]
  ))[0];
  if (!v) throw new HttpError(404, 'Voucher not found');
  const entries = await run(`SELECT id, account_name AS name, cr_dr, amount FROM voucher_entries WHERE voucher_id = $1 ORDER BY id`, [id]);
  return { ...v, vat: n(v.vat), tax: n(v.tax), dr: entries.filter((e) => e.cr_dr === 'dr').map((e) => ({ name: e.name, amount: n(e.amount) })), cr: entries.filter((e) => e.cr_dr === 'cr').map((e) => ({ name: e.name, amount: n(e.amount) })) };
}

export async function updateVoucher(run, id, d) {
  const old = await getVoucher(run, id);
  await assertUnlocked(run, old.voucher_date);
  const date = d.voucher_date || old.voucher_date;
  await assertUnlocked(run, date);
  const dr = await cleanEntries(run, d.dr, 'DR');
  const cr = await cleanEntries(run, d.cr, 'CR');
  if (sumOf(dr) !== sumOf(cr)) throw new HttpError(422, `DR (${sumOf(dr)}) and CR (${sumOf(cr)}) amounts must be equal.`);
  await applyOpening(run, old.voucher_date, old.dr, old.cr, -1);
  await run(`DELETE FROM voucher_entries WHERE voucher_id = $1`, [id]);
  await run(
    `UPDATE vouchers SET voucher_date=$1, fiscal_year=$2, pay_method=$3, pay_cheque_no=$4, pay_date=$5, description=$6, party=$7, vat=$8, tax=$9, updated_at=$10 WHERE id=$11`,
    [date, +date.slice(0, 4), d.pay_method || old.pay_method, d.pay_cheque_no || null, d.pay_date || null, d.description ?? old.description, d.party ?? old.party, n(d.vat), n(d.tax), nowTs(), id]
  );
  await insertEntries(run, id, dr, cr);
  await applyOpening(run, date, dr, cr, 1);
  return { id, voucher_no: old.voucher_no };
}

export async function deleteVoucher(run, id) {
  const v = await getVoucher(run, id);
  await assertUnlocked(run, v.voucher_date);
  await applyOpening(run, v.voucher_date, v.dr, v.cr, -1);
  // releasing memos: receipt vouchers free their collections, merged journals free their parts
  const memos = [...String(v.description || '').matchAll(/memo-(\d+)/g)].map((m) => m[1]);
  if (memos.length) {
    const ph = memos.map((_, i) => `$${i + 1}`).join(',');
    if (v.voucher_type === 'Receipt Voucher') await run(`UPDATE collections SET status = 'visible' WHERE id IN (${ph})`, memos.map(Number));
    else if (v.voucher_type === 'Journal') await run(`UPDATE vouchers SET status = 'Pending' WHERE voucher_no IN (${ph})`, memos.map((m) => `j_${m}`));
  }
  await run(`DELETE FROM voucher_entries WHERE voucher_id = $1`, [id]);
  await run(`DELETE FROM vouchers WHERE id = $1`, [id]);
  return { voucher_no: v.voucher_no };
}

export async function setVoucherState(run, id, action, user) {
  const v = (await run(`SELECT id, voucher_no, voucher_date FROM vouchers WHERE id = $1`, [id]))[0];
  if (!v) throw new HttpError(404, 'Voucher not found');
  const ts = nowTs();
  if (action === 'approve') await run(`UPDATE vouchers SET approval_status='approved', approved_by=$1, approved_at=$2, updated_at=$2 WHERE id=$3`, [user.id, ts, id]);
  else if (action === 'reject') await run(`UPDATE vouchers SET approval_status='rejected', updated_at=$1 WHERE id=$2`, [ts, id]);
  else if (action === 'cancel') { await assertUnlocked(run, String(v.voucher_date).slice(0, 10)); await run(`UPDATE vouchers SET status='Cancelled', updated_at=$1 WHERE id=$2`, [ts, id]); }
  else if (action === 'done') await run(`UPDATE vouchers SET status='Done', updated_at=$1 WHERE id=$2`, [ts, id]);
  else if (action === 'pending') await run(`UPDATE vouchers SET status='Pending', updated_at=$1 WHERE id=$2`, [ts, id]);
  else throw new HttpError(400, 'Unknown action');
  return { voucher_no: v.voucher_no };
}

// ----- search -----
export async function searchVouchers(run, q) {
  const w = [], p = [];
  const add = (sql, v) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
  if (q.from) add('v.voucher_date >= ?', q.from);
  if (q.to) add('v.voucher_date <= ?', q.to);
  if (q.type) add('v.voucher_type = ?', q.type);
  if (q.status) add('v.status = ?', q.status);
  if (q.approval) add('v.approval_status = ?', q.approval);
  if (q.party) add('LOWER(v.party) LIKE ?', `%${q.party.toLowerCase()}%`);
  if (q.account) add('EXISTS (SELECT 1 FROM voucher_entries e WHERE e.voucher_id = v.id AND LOWER(e.account_name) LIKE ?)', `%${q.account.toLowerCase()}%`);
  if (q.q) { p.push(`%${q.q.toLowerCase()}%`); w.push(`(LOWER(v.voucher_no) LIKE $${p.length} OR LOWER(COALESCE(v.description,'')) LIKE $${p.length})`); }
  const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
  const limit = Math.min(Math.max(+q.limit || 25, 1), 200);
  const page = Math.max(+q.page || 1, 1);
  const total = n((await run(`SELECT COUNT(*) AS c FROM vouchers v ${where}`, p))[0].c);
  const rows = await run(
    `SELECT v.id, v.voucher_no, v.voucher_type, v.status, v.approval_status, CAST(v.voucher_date AS text) AS voucher_date, v.description, v.party, v.pay_method,
            (SELECT COALESCE(SUM(amount),0) FROM voucher_entries e WHERE e.voucher_id = v.id AND e.cr_dr = 'dr') AS total
     FROM vouchers v ${where} ORDER BY v.voucher_date DESC, v.id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`, p
  );
  return { rows: rows.map((r) => ({ ...r, total: n(r.total) })), total, page, limit };
}

// ----- collections (cash collection entries that are later merged into one receipt voucher) -----
export async function createCollection(run, d) {
  if (!isDate(d.collection_date)) throw new HttpError(422, 'collection_date is required');
  const dr = await cleanEntries(run, d.dr, 'DR');
  const cr = await cleanEntries(run, d.cr, 'CR');
  if (sumOf(dr) !== sumOf(cr)) throw new HttpError(422, 'DR and CR amounts must be equal.');
  const ts = nowTs();
  const ins = await run(
    `INSERT INTO collections (collection_date, bill_section, customer_name, collection_type, type_name, type_cheque, type_date, collection_amount, description, status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'visible',$10,$10) RETURNING id`,
    [d.collection_date, d.bill_section || null, d.customer_name || null, d.collection_type || 'Cash', d.type_name || null, d.type_cheque || null, d.type_date || null, sumOf(dr), d.description || null, ts]
  );
  const id = ins[0].id;
  for (const e of dr) await run(`INSERT INTO collection_entries (collection_id, account_name, cr_dr, amount) VALUES ($1,$2,'dr',$3)`, [id, e.name, e.amount]);
  for (const e of cr) await run(`INSERT INTO collection_entries (collection_id, account_name, cr_dr, amount) VALUES ($1,$2,'cr',$3)`, [id, e.name, e.amount]);
  return { id };
}

export async function getCollection(run, id) {
  const c = (await run(
    `SELECT id, CAST(collection_date AS text) AS collection_date, bill_section, customer_name, collection_type, type_name, type_cheque, CAST(type_date AS text) AS type_date, collection_amount, description, status FROM collections WHERE id = $1`, [id]
  ))[0];
  if (!c) throw new HttpError(404, 'Collection not found');
  const e = await run(`SELECT account_name AS name, cr_dr, amount FROM collection_entries WHERE collection_id = $1 ORDER BY id`, [id]);
  return { ...c, collection_amount: n(c.collection_amount), dr: e.filter((x) => x.cr_dr === 'dr').map((x) => ({ name: x.name, amount: n(x.amount) })), cr: e.filter((x) => x.cr_dr === 'cr').map((x) => ({ name: x.name, amount: n(x.amount) })) };
}

export async function updateCollection(run, id, d) {
  const dr = await cleanEntries(run, d.dr, 'DR');
  const cr = await cleanEntries(run, d.cr, 'CR');
  if (sumOf(dr) !== sumOf(cr)) throw new HttpError(422, 'DR and CR amounts must be equal.');
  await run(
    `UPDATE collections SET collection_date=$1, bill_section=$2, customer_name=$3, collection_type=$4, type_name=$5, type_cheque=$6, type_date=$7, collection_amount=$8, description=$9, updated_at=$10 WHERE id=$11`,
    [d.collection_date, d.bill_section || null, d.customer_name || null, d.collection_type || 'Cash', d.type_name || null, d.type_cheque || null, d.type_date || null, sumOf(dr), d.description || null, nowTs(), id]
  );
  await run(`DELETE FROM collection_entries WHERE collection_id = $1`, [id]);
  for (const e of dr) await run(`INSERT INTO collection_entries (collection_id, account_name, cr_dr, amount) VALUES ($1,$2,'dr',$3)`, [id, e.name, e.amount]);
  for (const e of cr) await run(`INSERT INTO collection_entries (collection_id, account_name, cr_dr, amount) VALUES ($1,$2,'cr',$3)`, [id, e.name, e.amount]);
}

// Cash Collection Voucher: merge selected collections into ONE receipt voucher (r_N, status Done)
export async function mergeCollections(run, ids, user) {
  if (!Array.isArray(ids) || !ids.length) throw new HttpError(422, 'Select at least one collection');
  const cols = [];
  for (const id of ids) cols.push(await getCollection(run, id));
  if (cols.some((c) => c.status !== 'visible')) throw new HttpError(409, 'Some selected collections were already converted');
  const date = cols.slice().sort((a, b) => a.collection_date.localeCompare(b.collection_date))[0].collection_date;
  await assertUnlocked(run, date);
  const dr = cols.flatMap((c) => c.dr), cr = cols.flatMap((c) => c.cr);
  const no = await nextVoucherNumber(run, 'r');
  const description = cols.length > 1 ? `Multiple vouchers added: ${cols.map((c) => `memo-${c.id}`).join(', ')}` : `Voucher ID: memo-${cols[0].id}`;
  const ts = nowTs();
  const ins = await run(
    `INSERT INTO vouchers (voucher_type, voucher_no, fiscal_year, voucher_date, pay_method, description, vat, tax, status, approval_status, created_at, updated_at)
     VALUES ('Receipt Voucher',$1,$2,$3,'Cash',$4,0,0,'Done','approved',$5,$5) RETURNING id`,
    [`r_${no}`, +date.slice(0, 4), date, description, ts]
  );
  await insertEntries(run, ins[0].id, dr, cr);
  await applyOpening(run, date, dr, cr, 1);
  const ph = ids.map((_, i) => `$${i + 1}`).join(',');
  await run(`UPDATE collections SET status = 'done' WHERE id IN (${ph})`, ids.map(Number));
  return { id: ins[0].id, voucher_no: `r_${no}`, total: sumOf(dr) };
}

// Journal merge: several pending journals -> one 'Multiple' journal; originals become Done
export async function mergeJournals(run, ids) {
  if (!Array.isArray(ids) || !ids.length) throw new HttpError(422, 'Select at least one voucher');
  const vs = [];
  for (const id of ids) vs.push(await getVoucher(run, id));
  if (vs.some((v) => v.voucher_type !== 'Journal')) throw new HttpError(422, 'Only Journal vouchers can be merged');
  const date = vs[0].voucher_date;
  await assertUnlocked(run, date);
  const dr = vs.flatMap((v) => v.dr), cr = vs.flatMap((v) => v.cr);
  const base = String(vs[0].voucher_no).replace(/^j_/, '');
  const ts = nowTs();
  const description = `Multiple Journal vouchers added: ${vs.map((v) => `memo-${String(v.voucher_no).replace(/^j_/, '')}`).join(', ')}`;
  const ins = await run(
    `INSERT INTO vouchers (voucher_type, voucher_no, fiscal_year, voucher_date, pay_method, description, vat, tax, status, approval_status, created_at, updated_at)
     VALUES ('Journal',$1,$2,$3,'Cash',$4,0,0,'Multiple','approved',$5,$5) RETURNING id`,
    [`j_${base}`, +date.slice(0, 4), date, description, ts]
  );
  await insertEntries(run, ins[0].id, dr, cr);
  const ph = ids.map((_, i) => `$${i + 1}`).join(',');
  await run(`UPDATE vouchers SET status = 'Done', updated_at = $${ids.length + 1} WHERE id IN (${ph})`, [...ids.map(Number), ts]);
  return { id: ins[0].id, voucher_no: `j_${base}` };
}
