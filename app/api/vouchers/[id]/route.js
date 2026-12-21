import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { getVoucher, updateVoucher, deleteVoucher } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { params }) => withDb(async (run) => json(await getVoucher(run, +params.id))));

export const PUT = api(async (req, { params, user }) => {
  const d = await body(req);
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const out = await updateVoucher(r, +params.id, d);
    await logActivity(r, user, ip(req), 'update', 'vouchers', +params.id, `Updated voucher ${out.voucher_no}`);
    return out;
  })));
}, { need: 'update' });

export const DELETE = api(async (req, { params, user }) => withDb(async (run, tx) => json(await tx(async (r) => {
  const out = await deleteVoucher(r, +params.id);
  await logActivity(r, user, ip(req), 'delete', 'vouchers', +params.id, `Deleted voucher ${out.voucher_no}`);
  return out;
}))), { need: 'delete' });
