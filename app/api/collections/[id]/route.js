import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { getCollection, updateCollection } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';
import { HttpError } from '@/lib/util';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { params }) => withDb(async (run) => json(await getCollection(run, +params.id))));

export const PUT = api(async (req, { params, user }) => {
  const d = await body(req);
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const c = await getCollection(r, +params.id);
    if (c.status !== 'visible') throw new HttpError(409, 'This collection is already converted to a voucher');
    await updateCollection(r, +params.id, d);
    await logActivity(r, user, ip(req), 'update', 'collections', +params.id, `Updated collection #${params.id}`);
    return { ok: true };
  })));
}, { need: 'update' });

export const DELETE = api(async (req, { params, user }) => withDb(async (run, tx) => json(await tx(async (r) => {
  const c = await getCollection(r, +params.id);
  if (c.status !== 'visible') throw new HttpError(409, 'This collection is already converted to a voucher');
  await r('DELETE FROM collection_entries WHERE collection_id = $1', [+params.id]);
  await r('DELETE FROM collections WHERE id = $1', [+params.id]);
  await logActivity(r, user, ip(req), 'delete', 'collections', +params.id, `Deleted collection #${params.id}`);
  return { ok: true };
}))), { need: 'delete' });
