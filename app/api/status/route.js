import { api, json } from '@/lib/http';
import { withDb } from '@/lib/db';
import { fyCounts, defaultFY } from '@/lib/fy';
import { n } from '@/lib/util';

export const dynamic = 'force-dynamic';

const TABLES = ['users', 'subsidiary_ac', 'control_ac', 'ac_head', 'party', 'office_chief', 'vouchers', 'voucher_entries', 'collections', 'collection_entries', 'opening_balances', 'invoices', 'activity_logs'];

// What is actually in the database? (helps to check that an import worked)
export const GET = api(async () => withDb(async (run) => {
  const tables = [];
  for (const t of TABLES) {
    try { tables.push({ name: t, count: n((await run(`SELECT COUNT(*) AS c FROM ${t}`))[0].c) }); }
    catch { tables.push({ name: t, count: null }); } // table missing = migration not run
  }
  const r = (await run(`SELECT CAST(MIN(voucher_date) AS text) AS a, CAST(MAX(voucher_date) AS text) AS b FROM vouchers`).catch(() => [{}]))[0] || {};
  const statuses = await run(`SELECT status, COUNT(*) AS c FROM vouchers GROUP BY status`).catch(() => []);
  return json({
    tables, voucherRange: { from: r.a || null, to: r.b || null }, defaultFY: await defaultFY(run).catch(() => null), fyCounts: await fyCounts(run).catch(() => ({})),
    statuses: statuses.map((s) => ({ status: s.status, count: n(s.c) })), serverDate: new Date().toISOString().slice(0, 10),
  });
}), { need: 'super' });
