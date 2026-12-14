import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, nowTs, isDate, round2 } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = api(async () => withDb(async (run) => {
  const rows = await run(
    `SELECT s.id, s.bank_name, s.account_no, CAST(s.statement_date AS text) AS statement_date, s.opening_balance, s.closing_balance,
            (SELECT COUNT(*) FROM bank_statement_lines l WHERE l.bank_statement_id = s.id) AS lines,
            (SELECT COUNT(*) FROM bank_statement_lines l WHERE l.bank_statement_id = s.id AND l.reconciled) AS matched
     FROM bank_statements s ORDER BY s.statement_date DESC, s.id DESC`
  );
  return json({ rows: rows.map((r) => ({ ...r, opening_balance: n(r.opening_balance), closing_balance: n(r.closing_balance), lines: n(r.lines), matched: n(r.matched) })) });
}));

export const POST = api(async (req, { user }) => {
  const d = await body(req);
  if (!d.bank_name || !d.account_no || !isDate(d.statement_date)) throw new HttpError(422, 'Bank, account number and statement date are required');
  const lines = (d.lines || []).filter((l) => isDate(l.transaction_date) && (n(l.debit) > 0 || n(l.credit) > 0));
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const ts = nowTs();
    const s = (await r(
      `INSERT INTO bank_statements (bank_name, account_no, statement_date, opening_balance, closing_balance, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$6) RETURNING id`,
      [d.bank_name, d.account_no, d.statement_date, round2(d.opening_balance), round2(d.closing_balance), ts]
    ))[0];
    for (const l of lines)
      await r(`INSERT INTO bank_statement_lines (bank_statement_id, transaction_date, description, reference_no, debit, credit, reconciled, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,false,$7,$7)`,
        [s.id, l.transaction_date, l.description || null, l.reference_no || null, round2(l.debit), round2(l.credit), ts]);
    await logActivity(r, user, ip(req), 'create', 'bank_statements', s.id, `Bank statement ${d.bank_name} (${lines.length} lines)`);
    return { id: s.id, lines: lines.length };
  }), 201));
});
