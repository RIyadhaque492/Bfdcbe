import { api, json, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { setVoucherState } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

// POST /api/vouchers/:id/approve | reject | cancel | done | pending
export const POST = api(async (req, { params, user }) => withDb(async (run, tx) => json(await tx(async (r) => {
  const out = await setVoucherState(r, +params.id, params.action, user);
  await logActivity(r, user, ip(req), params.action, 'vouchers', +params.id, `${params.action} voucher ${out.voucher_no}`);
  return out;
}))), { need: 'update' });
