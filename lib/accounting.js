// Accounting engine: every function takes `run(sql, params)` and returns plain JSON.
// Account links are by NAME: voucher_entries.account_name = ac_head.ac_head_name_eng (as in the original Laravel app).
import { n, addDays, fyBounds, currentFY } from '@/lib/util';

const OK = `v.status IN ('Pending','Done')`;
const JOINS = `FROM voucher_entries ve JOIN vouchers v ON v.id = ve.voucher_id`;
const HEAD_JOINS = `${JOINS}
  JOIN ac_head ah ON ah.ac_head_name_eng = ve.account_name
  JOIN control_ac ca ON ca.id = ah.control_ac_id
  JOIN subsidiary_ac sa ON sa.id = ca.subsidiary_ac_id`;
const SIGNED = `CASE WHEN ve.cr_dr='dr' THEN ve.amount ELSE -ve.amount END`;
const DR = `CASE WHEN ve.cr_dr='dr' THEN ve.amount ELSE 0 END`;
const CR = `CASE WHEN ve.cr_dr='cr' THEN ve.amount ELSE 0 END`;
const RECV = `LOWER(ve.account_name) LIKE 'bill%receivable%'`; // "Bills Receivable Of ..." accounts used for party ledgers
const PAYB = `LOWER(ve.account_name) LIKE '%payable%'`;

// ---------- opening balances (initial balance on the head + all earlier entries) ----------
export async function openingByHead(run, from) {
  const heads = await run(
    `SELECT ac_head_name_eng AS name, control_ac_id AS cid, opening_balance AS ob, opening_balance_type AS obt,
            CAST(initialization_date AS text) AS init FROM ac_head`
  );
  const mv = await run(
    `SELECT ve.account_name AS name, SUM(${SIGNED}) AS bal ${JOINS} WHERE v.voucher_date < $1 AND ${OK} GROUP BY ve.account_name`,
    [from]
  );
  const moved = new Map(mv.map((r) => [r.name, n(r.bal)]));
  const out = new Map();
  for (const h of heads) {
    let o = moved.get(h.name) || 0;
    if (h.init && h.init < from) { const b = n(h.ob); o += h.obt === 'cr' ? -b : b; }
    out.set(h.name, { opening: o, cid: h.cid });
  }
  return out;
}

async function openingForHead(run, head, from) {
  const h = (await run(
    `SELECT opening_balance AS ob, opening_balance_type AS obt, CAST(initialization_date AS text) AS init FROM ac_head WHERE ac_head_name_eng = $1 LIMIT 1`,
    [head]
  ))[0];
  let o = 0;
  if (h && h.init && h.init < from) { const b = n(h.ob); o = h.obt === 'cr' ? -b : b; }
  const r = await run(
    `SELECT COALESCE(SUM(${SIGNED}),0) AS bal ${JOINS} WHERE ve.account_name = $1 AND v.voucher_date < $2 AND ${OK}`,
    [head, from]
  );
  return o + n(r[0].bal);
}

// ---------- chart of accounts ----------
export async function chartOfAccounts(run) {
  const subs = await run(`SELECT id, account_id, accounts_group, account_name FROM subsidiary_ac ORDER BY accounts_group, account_name`);
  const ctls = await run(`SELECT id, account_id, subsidiary_ac_id, account_name FROM control_ac ORDER BY account_name`);
  const heads = await run(`SELECT id, ac_head_id, control_ac_id, ac_head_name_eng AS name, is_status FROM ac_head ORDER BY ac_head_name_eng`);
  return subs.map((s) => ({
    ...s,
    controls: ctls.filter((c) => c.subsidiary_ac_id === s.id).map((c) => ({ ...c, heads: heads.filter((h) => h.control_ac_id === c.id) })),
  }));
}

// ---------- trial balance (per control account: opening, period Dr/Cr, closing) ----------
export async function trialBalance(run, from, to) {
  const open = await openingByHead(run, from);
  const mv = await run(
    `SELECT ca.id AS cid, SUM(${DR}) AS dr, SUM(${CR}) AS cr ${HEAD_JOINS} WHERE v.voucher_date BETWEEN $1 AND $2 AND ${OK} GROUP BY ca.id`,
    [from, to]
  );
  const ctl = await run(
    `SELECT ca.id AS cid, ca.account_name AS name, sa.account_name AS sub, sa.accounts_group AS grp FROM control_ac ca JOIN subsidiary_ac sa ON sa.id = ca.subsidiary_ac_id`
  );
  const map = new Map(ctl.map((c) => [c.cid, { grp: c.grp, sub: c.sub, name: c.name, opening: 0, dr: 0, cr: 0 }]));
  for (const o of open.values()) { const t = map.get(o.cid); if (t) t.opening += o.opening; }
  for (const r of mv) { const t = map.get(r.cid); if (t) { t.dr += n(r.dr); t.cr += n(r.cr); } }
  const rows = [...map.values()]
    .filter((r) => r.opening || r.dr || r.cr)
    .map((r) => ({ ...r, closing: r.opening + r.dr - r.cr }))
    .sort((a, b) => (a.grp + a.sub + a.name).localeCompare(b.grp + b.sub + b.name));
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  return { rows, totals: { opening: sum('opening'), dr: sum('dr'), cr: sum('cr'), closing: sum('closing') } };
}

// ---------- ledgers ----------
export async function acHeadLedger(run, head, from, to) {
  const opening = await openingForHead(run, head, from);
  const rows = await run(
    `SELECT v.id AS voucher_id, v.voucher_no, v.voucher_type, v.description, CAST(v.voucher_date AS text) AS date, ve.cr_dr, ve.amount
     ${JOINS} WHERE ve.account_name = $1 AND v.voucher_date BETWEEN $2 AND $3 AND ${OK} ORDER BY v.voucher_date, v.id, ve.id`,
    [head, from, to]
  );
  let bal = opening, dr = 0, cr = 0;
  const lines = rows.map((r) => {
    const d = r.cr_dr === 'dr' ? n(r.amount) : 0, c = r.cr_dr === 'cr' ? n(r.amount) : 0;
    dr += d; cr += c; bal += d - c;
    return { voucher_id: r.voucher_id, voucher_no: r.voucher_no, voucher_type: r.voucher_type, description: r.description, date: r.date, dr: d, cr: c, balance: bal };
  });
  return { head, opening, lines, totals: { dr, cr }, closing: bal };
}

export async function controlLedger(run, control, from, to) {
  const heads = await run(
    `SELECT ah.ac_head_name_eng AS name FROM ac_head ah JOIN control_ac ca ON ca.id = ah.control_ac_id WHERE ca.account_name = $1 ORDER BY ah.ac_head_name_eng`,
    [control]
  );
  const open = await openingByHead(run, from);
  const mv = await run(
    `SELECT ve.account_name AS name, SUM(${DR}) AS dr, SUM(${CR}) AS cr ${HEAD_JOINS}
     WHERE ca.account_name = $1 AND v.voucher_date BETWEEN $2 AND $3 AND ${OK} GROUP BY ve.account_name`,
    [control, from, to]
  );
  const m = new Map(mv.map((r) => [r.name, r]));
  const rows = heads
    .map((h) => {
      const o = open.get(h.name)?.opening || 0, dr = n(m.get(h.name)?.dr), cr = n(m.get(h.name)?.cr);
      return { name: h.name, opening: o, dr, cr, closing: o + dr - cr };
    })
    .filter((r) => r.opening || r.dr || r.cr);
  return { control, rows, totals: totalsOf(rows) };
}

export async function subLedger(run, sub, from, to) {
  const tb = await trialBalance(run, from, to);
  const rows = tb.rows.filter((r) => r.sub === sub);
  return { sub, rows, totals: totalsOf(rows) };
}

const totalsOf = (rows) => ({
  opening: rows.reduce((s, r) => s + r.opening, 0),
  dr: rows.reduce((s, r) => s + r.dr, 0),
  cr: rows.reduce((s, r) => s + r.cr, 0),
  closing: rows.reduce((s, r) => s + r.closing, 0),
});

export async function controlSummary(run, from, to) {
  const rows = await run(
    `SELECT ca.accounts_group AS grp, SUM(${DR}) AS dr, SUM(${CR}) AS cr ${HEAD_JOINS}
     WHERE v.voucher_date BETWEEN $1 AND $2 AND ${OK} GROUP BY ca.accounts_group ORDER BY ca.accounts_group`,
    [from, to]
  );
  const out = rows.map((r) => ({ group: r.grp, dr: n(r.dr), cr: n(r.cr), balance: n(r.dr) - n(r.cr) })).filter((r) => r.dr || r.cr);
  return { rows: out, totals: { dr: out.reduce((s, r) => s + r.dr, 0), cr: out.reduce((s, r) => s + r.cr, 0) } };
}

export async function controlBalance(run, from, to) {
  const tb = await trialBalance(run, from, to);
  return { rows: tb.rows, totals: tb.totals };
}

// ---------- party ledgers (parties are free-text names on vouchers; receivable accounts only) ----------
export async function partyLedger(run, party, from, to) {
  const ob = await run(
    `SELECT COALESCE(SUM(${SIGNED}),0) AS bal ${JOINS} WHERE v.party = $1 AND ${RECV} AND v.voucher_date < $2 AND ${OK}`,
    [party, from]
  );
  const rows = await run(
    `SELECT v.id AS voucher_id, v.voucher_no, v.description, CAST(v.voucher_date AS text) AS date, SUM(${DR}) AS dr, SUM(${CR}) AS cr
     ${JOINS} WHERE v.party = $1 AND ${RECV} AND v.voucher_date BETWEEN $2 AND $3 AND ${OK}
     GROUP BY v.id, v.voucher_no, v.description, v.voucher_date ORDER BY v.voucher_date, v.id`,
    [party, from, to]
  );
  const opening = n(ob[0].bal);
  let bal = opening, dr = 0, cr = 0;
  const lines = rows.map((r) => { const d = n(r.dr), c = n(r.cr); dr += d; cr += c; bal += d - c; return { ...r, dr: d, cr: c, balance: bal }; });
  return { party, opening, lines, totals: { dr, cr }, closing: bal };
}

export async function allPartyLedger(run, from, to) {
  const rows = await run(
    `SELECT v.party AS party,
        SUM(CASE WHEN v.voucher_date < $1 THEN (${SIGNED}) ELSE 0 END) AS opening,
        SUM(CASE WHEN v.voucher_date >= $1 AND ve.cr_dr='dr' THEN ve.amount ELSE 0 END) AS dr,
        SUM(CASE WHEN v.voucher_date >= $1 AND ve.cr_dr='cr' THEN ve.amount ELSE 0 END) AS cr
     ${JOINS} WHERE v.voucher_date <= $2 AND ${OK} AND ${RECV} AND v.party IS NOT NULL AND v.party <> ''
     GROUP BY v.party ORDER BY v.party`,
    [from, to]
  );
  const out = rows.map((r) => ({ party: r.party, opening: n(r.opening), dr: n(r.dr), cr: n(r.cr), closing: n(r.opening) + n(r.dr) - n(r.cr) }))
    .filter((r) => r.opening || r.dr || r.cr);
  return { rows: out, totals: totalsOf(out) };
}

export async function partyOutstanding(run, asOf) {
  const r = await allPartyLedger(run, '1900-01-01', asOf);
  const rows = r.rows.filter((x) => Math.abs(x.closing) > 0.004).sort((a, b) => b.closing - a.closing);
  return { rows, total: rows.reduce((s, x) => s + x.closing, 0) };
}

// ---------- AR / AP ageing (FIFO: payments clear the oldest bills first) ----------
export async function aging(run, asOf, kind = 'ar') {
  const filter = kind === 'ap' ? PAYB : RECV;
  const rows = await run(
    `SELECT v.party AS party, CAST(v.voucher_date AS text) AS d, ve.cr_dr AS cr_dr, ve.amount AS amount
     ${JOINS} WHERE ${filter} AND ${OK} AND v.voucher_date <= $1 AND v.party IS NOT NULL AND v.party <> ''
     ORDER BY v.party, v.voucher_date, v.id`,
    [asOf]
  );
  const byParty = new Map();
  for (const r of rows) { if (!byParty.has(r.party)) byParty.set(r.party, []); byParty.get(r.party).push(r); }
  const asOfMs = Date.parse(asOf + 'T00:00:00Z');
  const out = [];
  for (const [party, list] of byParty) {
    const bills = []; // open items: receivable = debits, payable = credits
    let settle = 0;
    for (const r of list) {
      const isBill = kind === 'ap' ? r.cr_dr === 'cr' : r.cr_dr === 'dr';
      if (isBill) bills.push({ d: r.d, amt: n(r.amount) }); else settle += n(r.amount);
    }
    for (const b of bills) { const take = Math.min(b.amt, settle); b.amt -= take; settle -= take; }
    const bk = { b0: 0, b30: 0, b60: 0, b90: 0 };
    for (const b of bills) {
      if (b.amt <= 0.004) continue;
      const days = Math.floor((asOfMs - Date.parse(b.d + 'T00:00:00Z')) / 86400000);
      if (days <= 30) bk.b0 += b.amt; else if (days <= 60) bk.b30 += b.amt; else if (days <= 90) bk.b60 += b.amt; else bk.b90 += b.amt;
    }
    const total = bk.b0 + bk.b30 + bk.b60 + bk.b90;
    if (total > 0.004) out.push({ party, ...bk, total, advance: settle > 0.004 ? settle : 0 });
  }
  out.sort((a, b) => b.total - a.total);
  const sum = (k) => out.reduce((s, r) => s + r[k], 0);
  return { kind, asOf, rows: out, totals: { b0: sum('b0'), b30: sum('b30'), b60: sum('b60'), b90: sum('b90'), total: sum('total') } };
}

// ---------- trading / profit & loss / balance sheet ----------
const TRADING_SUBS = ['Sales and Services', 'Services', 'Operational Expenditure'];
const PL_SUBS = ['Others Income', 'Non-operating Expenses', 'Administrative Expenditure'];

async function bySubs(run, subs, from, to) {
  const ph = subs.map((_, i) => `$${i + 3}`).join(',');
  const rows = await run(
    `SELECT sa.accounts_group AS grp, sa.account_name AS sub, ca.account_name AS control, SUM(${SIGNED}) AS amount
     ${HEAD_JOINS} WHERE sa.account_name IN (${ph}) AND v.voucher_date BETWEEN $1 AND $2 AND ${OK}
     GROUP BY sa.accounts_group, sa.account_name, ca.account_name ORDER BY sa.accounts_group, sa.account_name, ca.account_name`,
    [from, to, ...subs]
  );
  return rows.map((r) => ({ group: r.grp, sub: r.sub, control: r.control, amount: n(r.amount) }));
}

export async function tradingAccount(run, from, to) {
  const rows = await bySubs(run, TRADING_SUBS, from, to);
  const income = -rows.filter((r) => r.group === 'Income').reduce((s, r) => s + r.amount, 0);
  const expense = rows.filter((r) => r.group === 'Expenses').reduce((s, r) => s + r.amount, 0);
  return { rows, income, expense, grossProfit: income - expense };
}

export async function profitLoss(run, from, to) {
  const trading = await tradingAccount(run, from, to);
  const rows = await bySubs(run, PL_SUBS, from, to);
  const income = -rows.filter((r) => r.group === 'Income').reduce((s, r) => s + r.amount, 0);
  const expense = rows.filter((r) => r.group === 'Expenses').reduce((s, r) => s + r.amount, 0);
  return { trading, rows, otherIncome: income, otherExpense: expense, grossProfit: trading.grossProfit, netProfit: trading.grossProfit + income - expense };
}

// Balance sheet "as at" end date: closing balance of every Asset / Liability control account + cumulative profit.
export async function balanceSheet(run, from, to) {
  const asAt = addDays(to, 1);
  const open = await openingByHead(run, asAt); // everything before to+1 = through `to`
  const ctl = await run(
    `SELECT ca.id AS cid, ca.account_name AS control, sa.account_name AS sub, sa.accounts_group AS grp FROM control_ac ca JOIN subsidiary_ac sa ON sa.id = ca.subsidiary_ac_id`
  );
  const bal = new Map();
  for (const o of open.values()) bal.set(o.cid, (bal.get(o.cid) || 0) + o.opening);
  const rows = ctl.map((c) => ({ ...c, balance: bal.get(c.cid) || 0 })).filter((r) => Math.abs(r.balance) > 0.004);
  const assets = rows.filter((r) => r.grp === 'Assets');
  const liabilities = rows.filter((r) => r.grp === 'Liabilities');
  const plCum = -rows.filter((r) => r.grp === 'Income' || r.grp === 'Expenses').reduce((s, r) => s + r.balance, 0);
  const totalAssets = assets.reduce((s, r) => s + r.balance, 0);
  const totalLiab = -liabilities.reduce((s, r) => s + r.balance, 0) + plCum;
  const period = await profitLoss(run, from, to);
  return { asAt: to, assets, liabilities, profitCumulative: plCum, profitPeriod: period.netProfit, totalAssets, totalLiabilities: totalLiab, difference: totalAssets - totalLiab };
}

// ---------- bank book / voucher lists ----------
export async function bankBook(run, from, to, head) {
  const heads = await run(`SELECT ac_head_name_eng AS name FROM ac_head WHERE LOWER(ac_head_name_eng) LIKE '%bank%' ORDER BY ac_head_name_eng`);
  const names = head ? [head] : heads.map((h) => h.name);
  const result = [];
  for (const name of names) {
    const l = await acHeadLedger(run, name, from, to);
    if (l.opening || l.lines.length) result.push(l);
  }
  return { heads: heads.map((h) => h.name), accounts: result };
}

export async function voucherByDate(run, from, to) {
  const rows = await run(
    `SELECT v.id, v.voucher_no, v.voucher_type, v.status, v.description, CAST(v.voucher_date AS text) AS date,
            (SELECT COALESCE(SUM(amount),0) FROM voucher_entries WHERE voucher_id = v.id AND cr_dr = 'dr') AS total
     FROM vouchers v WHERE v.voucher_date BETWEEN $1 AND $2 ORDER BY v.voucher_date, v.id`,
    [from, to]
  );
  const days = new Map();
  for (const r of rows) { if (!days.has(r.date)) days.set(r.date, []); days.get(r.date).push({ ...r, total: n(r.total) }); }
  return { days: [...days].map(([date, vouchers]) => ({ date, vouchers, total: vouchers.reduce((s, v) => s + v.total, 0) })) };
}

export async function cancelledVouchers(run, from, to) {
  const rows = await run(
    `SELECT v.id, v.voucher_no, v.voucher_type, v.status, v.description, CAST(v.voucher_date AS text) AS date,
            (SELECT COALESCE(SUM(amount),0) FROM voucher_entries WHERE voucher_id = v.id AND cr_dr = 'dr') AS dr,
            (SELECT COALESCE(SUM(amount),0) FROM voucher_entries WHERE voucher_id = v.id AND cr_dr = 'cr') AS cr
     FROM vouchers v WHERE v.status IN ('Multiple','Cancelled') AND v.voucher_date BETWEEN $1 AND $2 ORDER BY v.voucher_date, v.id`,
    [from, to]
  );
  const out = rows.map((r) => ({ ...r, dr: n(r.dr), cr: n(r.cr) }));
  return { rows: out, totals: { dr: out.reduce((s, r) => s + r.dr, 0), cr: out.reduce((s, r) => s + r.cr, 0) } };
}

// ---------- budget vs actual ----------
export async function budgetVsActual(run, fy) {
  const [from, to] = fyBounds(fy);
  const budgets = await run(
    `SELECT b.id, b.ac_head_id, b.budgeted_amount AS budget, ah.ac_head_name_eng AS head, sa.accounts_group AS grp
     FROM budgets b JOIN ac_head ah ON ah.id = b.ac_head_id JOIN control_ac ca ON ca.id = ah.control_ac_id JOIN subsidiary_ac sa ON sa.id = ca.subsidiary_ac_id
     WHERE b.fiscal_year = $1 ORDER BY sa.accounts_group, ah.ac_head_name_eng`,
    [fy]
  );
  const act = await run(`SELECT ve.account_name AS name, SUM(${SIGNED}) AS bal ${JOINS} WHERE v.voucher_date BETWEEN $1 AND $2 AND ${OK} GROUP BY ve.account_name`, [from, to]);
  const m = new Map(act.map((r) => [r.name, n(r.bal)]));
  const rows = budgets.map((b) => {
    const bal = m.get(b.head) || 0;
    const actual = b.grp === 'Income' ? -bal : bal; // income = credit balance, expense = debit balance
    const budget = n(b.budget);
    return { head: b.head, group: b.grp, budget, actual, variance: actual - budget, pct: budget ? (actual / budget) * 100 : null };
  });
  return { fy, rows, totals: { budget: rows.reduce((s, r) => s + r.budget, 0), actual: rows.reduce((s, r) => s + r.actual, 0) } };
}

// ---------- dashboard ----------
export async function dashboard(run, fy) {
  const [from, to] = fyBounds(fy);
  const one = async (sql, p = []) => (await run(sql, p))[0] || {};
  const pend = await one(`SELECT COUNT(*) AS c FROM vouchers WHERE status = 'Pending'`);
  const merged = await one(`SELECT COUNT(*) AS c FROM vouchers WHERE status = 'Multiple'`);
  const heads = await one(`SELECT COUNT(*) AS c FROM ac_head WHERE is_status = 'active'`);
  const fv = await one(`SELECT COUNT(*) AS c FROM vouchers WHERE voucher_date BETWEEN $1 AND $2`, [from, to]);
  const tot = await one(`SELECT SUM(${CR}) AS inc, SUM(${DR}) AS exp ${JOINS} WHERE v.voucher_date BETWEEN $1 AND $2`, [from, to]);
  const col = await one(`SELECT COUNT(*) AS c, COALESCE(SUM(collection_amount),0) AS s FROM collections WHERE collection_date BETWEEN $1 AND $2`, [from, to]);
  const types = await run(`SELECT voucher_type AS t, COUNT(*) AS c FROM vouchers WHERE voucher_date BETWEEN $1 AND $2 GROUP BY voucher_type`, [from, to]);
  const monthly = await run(
    `SELECT SUBSTR(CAST(v.voucher_date AS text),1,7) AS ym, SUM(${CR}) AS cr, SUM(${DR}) AS dr ${JOINS} WHERE v.voucher_date BETWEEN $1 AND $2 GROUP BY SUBSTR(CAST(v.voucher_date AS text),1,7)`,
    [from, to]
  );
  const top = await run(
    `SELECT ve.account_name AS name, SUM(ve.amount) AS total ${JOINS} WHERE v.voucher_date BETWEEN $1 AND $2 GROUP BY ve.account_name ORDER BY SUM(ve.amount) DESC LIMIT 10`,
    [from, to]
  );
  const recent = await run(
    `SELECT v.id, v.voucher_no, v.voucher_type, v.status, v.approval_status, CAST(v.voucher_date AS text) AS date, v.description FROM vouchers v ORDER BY v.voucher_date DESC, v.id DESC LIMIT 5`
  );
  const mm = new Map(monthly.map((r) => [r.ym, r]));
  const months = [], income = [], expense = [];
  let y = +fy.slice(0, 4), m = 7;
  for (let i = 0; i < 12; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    months.push(['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'][i]);
    income.push(n(mm.get(key)?.cr)); expense.push(n(mm.get(key)?.dr));
    if (++m > 12) { m = 1; y++; }
  }
  const cnt = (t) => n(types.find((x) => x.t === t)?.c);
  return {
    fy, pendingCount: n(pend.c), mergedCount: n(merged.c), activeHeads: n(heads.c), fiscalVoucherCount: n(fv.c),
    incomeTotal: n(tot.inc), expenseTotal: n(tot.exp), collectionTotal: n(col.s), collectionCount: n(col.c),
    journalCount: cnt('Journal'), receiptCount: cnt('Receipt Voucher'), paymentCount: cnt('Payment Voucher'),
    chart: { months, income, expense }, voucherTypes: types.map((t) => ({ type: t.t, count: n(t.c) })),
    topAccounts: top.map((t) => ({ name: t.name, total: n(t.total) })), recent,
  };
}

// ---------- MIS / tax / margin ----------
export async function misReport(run, fy) {
  const d = await dashboard(run, fy);
  const [from, to] = fyBounds(fy);
  const cnt = await run(
    `SELECT SUBSTR(CAST(voucher_date AS text),1,7) AS ym, COUNT(*) AS c FROM vouchers WHERE voucher_date BETWEEN $1 AND $2 GROUP BY SUBSTR(CAST(voucher_date AS text),1,7)`,
    [from, to]
  );
  const cm = new Map(cnt.map((r) => [r.ym, n(r.c)]));
  let y = +fy.slice(0, 4), m = 7;
  const rows = d.chart.months.map((label, i) => {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (++m > 12) { m = 1; y++; }
    return { month: label + ' ' + key.slice(0, 4), vouchers: cm.get(key) || 0, income: d.chart.income[i], expense: d.chart.expense[i], net: d.chart.income[i] - d.chart.expense[i] };
  });
  return { fy, rows, totals: { vouchers: rows.reduce((s, r) => s + r.vouchers, 0), income: d.incomeTotal, expense: d.expenseTotal } };
}

export async function taxReport(run, fy) {
  const [from, to] = fyBounds(fy);
  const rows = await run(
    `SELECT v.id, v.voucher_no, v.voucher_type, CAST(v.voucher_date AS text) AS date, v.party, v.vat, v.tax FROM vouchers v
     WHERE v.voucher_date BETWEEN $1 AND $2 AND (COALESCE(v.vat,0) > 0 OR COALESCE(v.tax,0) > 0) ORDER BY v.voucher_date, v.id`,
    [from, to]
  );
  const out = rows.map((r) => ({ ...r, vat: n(r.vat), tax: n(r.tax) }));
  return { fy, rows: out, totals: { vat: out.reduce((s, r) => s + r.vat, 0), tax: out.reduce((s, r) => s + r.tax, 0) } };
}

export async function profitMargin(run, from, to) {
  const pl = await profitLoss(run, from, to);
  const income = pl.trading.income + pl.otherIncome;
  return {
    income, tradingIncome: pl.trading.income, directCost: pl.trading.expense, grossProfit: pl.grossProfit,
    otherIncome: pl.otherIncome, otherExpense: pl.otherExpense, netProfit: pl.netProfit,
    grossMarginPct: pl.trading.income ? (pl.grossProfit / pl.trading.income) * 100 : null,
    netMarginPct: income ? (pl.netProfit / income) * 100 : null,
    rows: [...pl.trading.rows, ...pl.rows],
  };
}

export { currentFY };

// ---------- data integrity (finds problems such as vouchers where Dr != Cr) ----------
export async function integrityCheck(run) {
  const bad = await run(
    `SELECT v.id, v.voucher_no, v.voucher_type, CAST(v.voucher_date AS text) AS date, v.status,
            COALESCE(SUM(CASE WHEN e.cr_dr = 'dr' THEN e.amount ELSE 0 END),0) AS dr,
            COALESCE(SUM(CASE WHEN e.cr_dr = 'cr' THEN e.amount ELSE 0 END),0) AS cr
     FROM vouchers v LEFT JOIN voucher_entries e ON e.voucher_id = v.id
     GROUP BY v.id, v.voucher_no, v.voucher_type, v.voucher_date, v.status
     HAVING ABS(COALESCE(SUM(CASE WHEN e.cr_dr = 'dr' THEN e.amount ELSE 0 END),0) - COALESCE(SUM(CASE WHEN e.cr_dr = 'cr' THEN e.amount ELSE 0 END),0)) > 0.005
     ORDER BY v.voucher_date, v.id`
  );
  const dups = await run(`SELECT voucher_no, voucher_type, COUNT(*) AS c FROM vouchers WHERE status <> 'Multiple' GROUP BY voucher_no, voucher_type HAVING COUNT(*) > 1 ORDER BY voucher_no`);
  const unknown = await run(
    `SELECT DISTINCT ve.account_name AS name FROM voucher_entries ve LEFT JOIN ac_head ah ON ah.ac_head_name_eng = ve.account_name WHERE ah.id IS NULL`
  );
  const opening = await run(
    `SELECT COALESCE(SUM(CASE WHEN opening_balance_type = 'cr' THEN -opening_balance ELSE opening_balance END),0) AS s FROM ac_head`
  );
  return {
    unbalanced: bad.map((r) => ({ ...r, dr: n(r.dr), cr: n(r.cr), diff: n(r.dr) - n(r.cr) })),
    duplicateNumbers: dups.map((r) => ({ ...r, c: n(r.c) })),
    unknownAccounts: unknown.map((r) => r.name),
    openingBalanceNet: n(opening[0].s),
  };
}
