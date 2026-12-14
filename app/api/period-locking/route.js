import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, nowTs, currentFY } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';
const MONTHS = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const GET = api(async (req, { query }) => withDb(async (run) => {
  const fy = query.fy || currentFY();
  const rows = await run('SELECT month, is_locked FROM period_lockings WHERE fiscal_year = $1', [fy]);
  const locked = new Map(rows.map((r) => [r.month, !!r.is_locked && r.is_locked !== 'f' && r.is_locked !== 0]));
  const y0 = +fy.slice(0, 4);
  return json({ fy, months: MONTHS.map((m) => ({ month: m, label: `${NAMES[m - 1]} ${m >= 7 ? y0 : y0 + 1}`, locked: !!locked.get(m) })) });
}));

export const PUT = api(async (req, { user }) => {
  const { fiscal_year, month, locked } = await body(req);
  if (!/^\d{4}-\d{4}$/.test(fiscal_year || '') || !(month >= 1 && month <= 12)) throw new HttpError(422, 'fiscal_year and month are required');
  return withDb(async (run) => {
    const ts = nowTs();
    const ex = await run('SELECT id FROM period_lockings WHERE fiscal_year = $1 AND month = $2 LIMIT 1', [fiscal_year, month]);
    if (ex.length) await run('UPDATE period_lockings SET is_locked = $1, locked_by = $2, updated_at = $3 WHERE id = $4', [!!locked, user.id, ts, ex[0].id]);
    else await run('INSERT INTO period_lockings (fiscal_year, month, is_locked, locked_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$5)', [fiscal_year, month, !!locked, user.id, ts]);
    await logActivity(run, user, ip(req), locked ? 'lock' : 'unlock', 'period_lockings', null, `${locked ? 'Locked' : 'Unlocked'} ${fiscal_year} month ${month}`);
    return json({ ok: true });
  });
}, { need: 'update' });
