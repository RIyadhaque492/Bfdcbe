import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, nowTs, round2, isDate } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const POST = api(async (req, { params, user }) => {
  const d = await body(req);
  const a = round2(d.amount);
  if (!(a > 0)) throw new HttpError(422, 'Enter a positive amount');
  if (!isDate(d.settlement_date)) throw new HttpError(422, 'settlement_date is required');
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const adv = (await r('SELECT amount, settled_amount FROM advances WHERE id = $1', [params.id]))[0];
    if (!adv) throw new HttpError(404, 'Advance not found');
    const settled = round2(n(adv.settled_amount) + a);
    if (settled > n(adv.amount) + 0.004) throw new HttpError(422, 'Settlement exceeds the outstanding advance');
    const ts = nowTs();
    await r(`INSERT INTO advance_settlements (advance_id, settlement_date, amount, notes, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$5)`, [params.id, d.settlement_date, a, d.notes || null, ts]);
    const status = settled >= n(adv.amount) - 0.004 ? 'settled' : 'partial';
    await r('UPDATE advances SET settled_amount = $1, status = $2, updated_at = $3 WHERE id = $4', [settled, status, ts, params.id]);
    await logActivity(r, user, ip(req), 'settle', 'advances', +params.id, `Advance settlement ${a}`);
    return { settled_amount: settled, status };
  })));
});
