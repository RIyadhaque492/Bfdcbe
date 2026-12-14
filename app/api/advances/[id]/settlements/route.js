import { api, json } from '@/lib/http';
import { withDb } from '@/lib/db';
import { n } from '@/lib/util';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { params }) => withDb(async (run) => {
  const rows = await run('SELECT id, CAST(settlement_date AS text) AS settlement_date, amount, notes FROM advance_settlements WHERE advance_id = $1 ORDER BY settlement_date, id', [params.id]);
  return json({ rows: rows.map((r) => ({ ...r, amount: n(r.amount) })) });
}));
