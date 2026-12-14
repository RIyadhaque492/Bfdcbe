import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { createVoucher, searchVouchers } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { query }) => withDb(async (run) => json(await searchVouchers(run, query))));

export const POST = api(async (req, { user }) => {
  const d = await body(req);
  return withDb(async (run, tx) => {
    const out = await tx(async (r) => {
      const v = await createVoucher(r, d, user);
      await logActivity(r, user, ip(req), 'create', 'vouchers', v.id, `Created voucher ${v.voucher_no} (${v.total})`);
      return v;
    });
    return json(out, 201);
  });
});
