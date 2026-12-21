import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { mergeCollections } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

// Cash Collection Voucher: turn selected collections into one Receipt Voucher
export const POST = api(async (req, { user }) => {
  const { ids } = await body(req);
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const out = await mergeCollections(r, ids, user);
    await logActivity(r, user, ip(req), 'merge', 'vouchers', out.id, `Receipt voucher ${out.voucher_no} created from ${ids.length} collection(s)`);
    return out;
  }), 201));
});
