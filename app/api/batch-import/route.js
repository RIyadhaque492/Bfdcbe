import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { createVoucher } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';
import { HttpError } from '@/lib/util';

export const dynamic = 'force-dynamic';

// POST { dryRun?: boolean, rows: [{ voucher_type, voucher_date, debit, credit, amount, description, party, voucher_no? }] }
// Each row = one simple two-leg voucher. Rows are processed independently so one bad row never blocks the others.
export const POST = api(async (req, { user }) => {
  const { rows, dryRun } = await body(req);
  if (!Array.isArray(rows) || !rows.length) throw new HttpError(422, 'No rows supplied');
  if (rows.length > 500) throw new HttpError(422, 'Maximum 500 rows per import');
  return withDb(async (run, tx) => {
    const results = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      try {
        const data = { voucher_type: r.voucher_type || 'Journal', voucher_date: r.voucher_date, voucher_no: r.voucher_no || undefined, description: r.description, party: r.party,
          dr: [{ name: r.debit, amount: r.amount }], cr: [{ name: r.credit, amount: r.amount }] };
        if (dryRun) {
          await tx(async (t) => { await createVoucher(t, data, user); throw new HttpError(200, 'dry'); }).catch((e) => { if (e.message !== 'dry') throw e; });
          results.push({ row: i + 1, ok: true });
        } else {
          const v = await tx((t) => createVoucher(t, data, user));
          results.push({ row: i + 1, ok: true, voucher_no: v.voucher_no });
        }
      } catch (e) {
        results.push({ row: i + 1, ok: false, error: e.message });
      }
    }
    if (!dryRun) await logActivity(run, user, ip(req), 'batch_import', 'vouchers', null, `Batch import: ${results.filter((x) => x.ok).length}/${rows.length} rows`);
    return json({ results, imported: results.filter((x) => x.ok).length, failed: results.filter((x) => !x.ok).length });
  });
}, { need: 'update' });
