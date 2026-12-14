import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { createCollection } from '@/lib/vouchers';
import { logActivity } from '@/lib/activity';
import { n } from '@/lib/util';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { query }) => withDb(async (run) => {
  const w = [], p = [];
  if (query.status) { p.push(query.status); w.push(`c.status = $${p.length}`); }
  if (query.from) { p.push(query.from); w.push(`c.collection_date >= $${p.length}`); }
  if (query.to) { p.push(query.to); w.push(`c.collection_date <= $${p.length}`); }
  if (query.q) {
    p.push(`%${query.q.toLowerCase()}%`);
    w.push(`(LOWER(COALESCE(c.customer_name,'')) LIKE $${p.length} OR LOWER(COALESCE(c.description,'')) LIKE $${p.length} OR LOWER(COALESCE(c.bill_section,'')) LIKE $${p.length})`);
  }
  const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
  const limit = Math.min(Math.max(+query.limit || 50, 1), 500), page = Math.max(+query.page || 1, 1);
  const total = n((await run(`SELECT COUNT(*) AS c FROM collections c ${where}`, p))[0].c);
  const rows = await run(
    `SELECT c.id, CAST(c.collection_date AS text) AS collection_date, c.bill_section, c.customer_name, c.collection_type, c.type_name, c.type_cheque, c.collection_amount, c.description, c.status
     FROM collections c ${where} ORDER BY c.collection_date DESC, c.id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`, p
  );
  return json({ rows: rows.map((r) => ({ ...r, collection_amount: n(r.collection_amount) })), total, page, limit });
}));

export const POST = api(async (req, { user }) => {
  const d = await body(req);
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const out = await createCollection(r, d);
    await logActivity(r, user, ip(req), 'create', 'collections', out.id, `Created collection #${out.id}`);
    return out;
  }), 201));
});
