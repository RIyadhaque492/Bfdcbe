import { api, json } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, addDays } from '@/lib/util';

export const dynamic = 'force-dynamic';

// Statement + its lines + candidate book entries (bank accounts matching the bank name) for manual matching.
export const GET = api(async (req, { params }) => withDb(async (run) => {
  const s = (await run(`SELECT id, bank_name, account_no, CAST(statement_date AS text) AS statement_date, opening_balance, closing_balance FROM bank_statements WHERE id = $1`, [params.id]))[0];
  if (!s) throw new HttpError(404, 'Statement not found');
  const lines = await run(
    `SELECT id, CAST(transaction_date AS text) AS transaction_date, description, reference_no, debit, credit, reconciled, matched_voucher_id FROM bank_statement_lines WHERE bank_statement_id = $1 ORDER BY transaction_date, id`, [params.id]
  );
  const dates = lines.map((l) => l.transaction_date);
  const from = dates.length ? addDays(dates.reduce((a, b) => (a < b ? a : b)), -10) : s.statement_date;
  const to = dates.length ? addDays(dates.reduce((a, b) => (a > b ? a : b)), 10) : s.statement_date;
  const cand = await run(
    `SELECT v.id AS voucher_id, v.voucher_no, CAST(v.voucher_date AS text) AS date, v.description, ve.account_name, ve.cr_dr, ve.amount
     FROM voucher_entries ve JOIN vouchers v ON v.id = ve.voucher_id
     WHERE LOWER(ve.account_name) LIKE $1 AND v.voucher_date BETWEEN $2 AND $3 AND v.status IN ('Pending','Done') ORDER BY v.voucher_date, v.id`,
    [`%${s.bank_name.toLowerCase()}%`, from, to]
  );
  const matched = lines.filter((l) => l.reconciled).length;
  const un = lines.filter((l) => !l.reconciled).reduce((t, l) => t + n(l.credit) - n(l.debit), 0);
  return json({
    ...s, opening_balance: n(s.opening_balance), closing_balance: n(s.closing_balance),
    lines: lines.map((l) => ({ ...l, debit: n(l.debit), credit: n(l.credit) })),
    candidates: cand.map((c) => ({ ...c, amount: n(c.amount) })), matched, unreconciledNet: un,
  });
}));

export const DELETE = api(async (req, { params }) => withDb(async (run, tx) => json(await tx(async (r) => {
  await r('DELETE FROM bank_statement_lines WHERE bank_statement_id = $1', [params.id]);
  await r('DELETE FROM bank_statements WHERE id = $1', [params.id]);
  return { ok: true };
}))), { need: 'delete' });
