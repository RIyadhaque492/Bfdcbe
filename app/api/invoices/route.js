import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, nowTs, isDate, fyOfDate, round2 } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { query }) => withDb(async (run) => {
  const w = [], p = [];
  if (query.status) { p.push(query.status); w.push(`i.status = $${p.length}`); }
  if (query.fy) { p.push(query.fy); w.push(`i.fiscal_year = $${p.length}`); }
  if (query.q) { p.push(`%${query.q.toLowerCase()}%`); w.push(`(LOWER(i.invoice_no) LIKE $${p.length} OR LOWER(i.customer_name) LIKE $${p.length})`); }
  const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
  const rows = await run(
    `SELECT i.id, i.invoice_no, CAST(i.invoice_date AS text) AS invoice_date, CAST(i.due_date AS text) AS due_date, i.customer_name, i.total_amount, i.paid_amount, i.status, i.fiscal_year
     FROM invoices i ${where} ORDER BY i.invoice_date DESC, i.id DESC LIMIT 500`, p
  );
  const today = new Date().toISOString().slice(0, 10);
  return json({ rows: rows.map((r) => ({ ...r, total_amount: n(r.total_amount), paid_amount: n(r.paid_amount), balance: n(r.total_amount) - n(r.paid_amount), overdue: r.status !== 'paid' && r.due_date < today })) });
}));

export const POST = api(async (req, { user }) => {
  const d = await body(req);
  if (!isDate(d.invoice_date) || !isDate(d.due_date)) throw new HttpError(422, 'invoice_date and due_date are required');
  if (!d.customer_name) throw new HttpError(422, 'customer_name is required');
  const items = (d.items || []).filter((x) => x.description && n(x.amount) > 0);
  if (!items.length) throw new HttpError(422, 'Add at least one line item');
  const total = round2(items.reduce((s, x) => s + n(x.amount), 0));
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const fy = fyOfDate(d.invoice_date), yr = fy.slice(0, 4);
    const last = await r(`SELECT invoice_no FROM invoices WHERE invoice_no LIKE $1`, [`INV-${yr}-%`]);
    const next = last.reduce((m, x) => Math.max(m, parseInt(String(x.invoice_no).split('-')[2] || '0', 10) || 0), 0) + 1;
    const no = `INV-${yr}-${String(next).padStart(4, '0')}`;
    const ts = nowTs();
    const ins = await r(
      `INSERT INTO invoices (invoice_no, collection_id, invoice_date, due_date, customer_name, customer_address, total_amount, paid_amount, status, fiscal_year, notes, created_at, updated_at)
       VALUES ($1,NULL,$2,$3,$4,$5,$6,0,$7,$8,$9,$10,$10) RETURNING id`,
      [no, d.invoice_date, d.due_date, d.customer_name, d.customer_address || null, total, d.status || 'sent', fy, d.notes || null, ts]
    );
    for (const it of items) await r(`INSERT INTO invoice_items (invoice_id, description, account_name, amount) VALUES ($1,$2,$3,$4)`, [ins[0].id, it.description, it.account_name || null, round2(it.amount)]);
    await logActivity(r, user, ip(req), 'create', 'invoices', ins[0].id, `Created invoice ${no}`);
    return { id: ins[0].id, invoice_no: no, total };
  }), 201));
});
