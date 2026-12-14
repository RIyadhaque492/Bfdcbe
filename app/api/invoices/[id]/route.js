import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, nowTs, round2 } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { params }) => withDb(async (run) => {
  const i = (await run(
    `SELECT id, invoice_no, CAST(invoice_date AS text) AS invoice_date, CAST(due_date AS text) AS due_date, customer_name, customer_address, total_amount, paid_amount, status, fiscal_year, notes FROM invoices WHERE id = $1`, [params.id]
  ))[0];
  if (!i) throw new HttpError(404, 'Invoice not found');
  const items = await run(`SELECT description, account_name, amount FROM invoice_items WHERE invoice_id = $1 ORDER BY id`, [params.id]);
  return json({ ...i, total_amount: n(i.total_amount), paid_amount: n(i.paid_amount), items: items.map((x) => ({ ...x, amount: n(x.amount) })) });
}));

export const PUT = api(async (req, { params, user }) => {
  const d = await body(req);
  const items = (d.items || []).filter((x) => x.description && n(x.amount) > 0);
  if (!items.length) throw new HttpError(422, 'Add at least one line item');
  const total = round2(items.reduce((s, x) => s + n(x.amount), 0));
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const old = (await r('SELECT paid_amount FROM invoices WHERE id = $1', [params.id]))[0];
    if (!old) throw new HttpError(404, 'Invoice not found');
    const paid = n(old.paid_amount);
    const status = d.status && ['draft', 'sent', 'cancelled'].includes(d.status) && paid === 0 ? d.status : paid >= total ? 'paid' : paid > 0 ? 'partial' : 'sent';
    await r(`UPDATE invoices SET invoice_date=$1, due_date=$2, customer_name=$3, customer_address=$4, total_amount=$5, status=$6, notes=$7, updated_at=$8 WHERE id=$9`,
      [d.invoice_date, d.due_date, d.customer_name, d.customer_address || null, total, status, d.notes || null, nowTs(), params.id]);
    await r('DELETE FROM invoice_items WHERE invoice_id = $1', [params.id]);
    for (const it of items) await r(`INSERT INTO invoice_items (invoice_id, description, account_name, amount) VALUES ($1,$2,$3,$4)`, [params.id, it.description, it.account_name || null, round2(it.amount)]);
    await logActivity(r, user, ip(req), 'update', 'invoices', +params.id, `Updated invoice #${params.id}`);
    return { ok: true };
  })));
}, { need: 'update' });

export const DELETE = api(async (req, { params, user }) => withDb(async (run, tx) => json(await tx(async (r) => {
  await r('DELETE FROM invoice_items WHERE invoice_id = $1', [params.id]);
  await r('DELETE FROM invoices WHERE id = $1', [params.id]);
  await logActivity(r, user, ip(req), 'delete', 'invoices', +params.id, `Deleted invoice #${params.id}`);
  return { ok: true };
}))), { need: 'delete' });
