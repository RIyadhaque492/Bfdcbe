import { api, json } from '@/lib/http';
import { withDb } from '@/lib/db';
import { n } from '@/lib/util';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { query }) => withDb(async (run) => {
  const w = [], p = [];
  if (query.action) { p.push(query.action); w.push(`action = $${p.length}`); }
  if (query.from) { p.push(query.from); w.push(`created_at >= $${p.length}`); }
  if (query.to) { p.push(query.to + ' 23:59:59'); w.push(`created_at <= $${p.length}`); }
  if (query.q) { p.push(`%${query.q.toLowerCase()}%`); w.push(`(LOWER(COALESCE(user_name,'')) LIKE $${p.length} OR LOWER(COALESCE(description,'')) LIKE $${p.length})`); }
  const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
  const limit = Math.min(+query.limit || 50, 200), page = Math.max(+query.page || 1, 1);
  const total = n((await run(`SELECT COUNT(*) AS c FROM activity_logs ${where}`, p))[0].c);
  const rows = await run(`SELECT id, user_name, user_type, ip_address, action, model_type, model_id, description, CAST(created_at AS text) AS created_at FROM activity_logs ${where} ORDER BY id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`, p);
  return json({ rows, total, page, limit });
}), { need: 'super' });
