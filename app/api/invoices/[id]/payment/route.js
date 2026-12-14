import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, nowTs, round2 } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const POST = api(async (req, { params, user }) => {
  const { amount } = await body(req);
  const a = round2(amount);
  if (!(a > 0)) throw new HttpError(422, 'Enter a positive amount');
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const i = (await r('SELECT total_amount, paid_amount FROM invoices WHERE id = $1', [params.id]))[0];
    if (!i) throw new HttpError(404, 'Invoice not found');
    const paid = round2(n(i.paid_amount) + a);
    if (paid > n(i.total_amount) + 0.004) throw new HttpError(422, 'Payment exceeds the invoice balance');
    const status = paid >= n(i.total_amount) - 0.004 ? 'paid' : 'partial';
    await r('UPDATE invoices SET paid_amount = $1, status = $2, updated_at = $3 WHERE id = $4', [paid, status, nowTs(), params.id]);
    await logActivity(r, user, ip(req), 'payment', 'invoices', +params.id, `Invoice payment ${a}`);
    return { paid_amount: paid, status };
  })));
});
