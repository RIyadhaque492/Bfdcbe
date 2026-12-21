import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { mergeJournals } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const POST = api(async (req, { user }) => {
  const { ids } = await body(req);
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const out = await mergeJournals(r, ids);
    await logActivity(r, user, ip(req), 'merge', 'vouchers', out.id, `Merged journals into ${out.voucher_no}`);
    return out;
  }), 201));
});
