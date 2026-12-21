import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, nowTs, fiscalYearList, fyBounds } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

async function setLocks(run, fy, locked, userId) {
  const ts = nowTs();
  for (let m = 1; m <= 12; m++) {
    const ex = await run('SELECT id FROM period_lockings WHERE fiscal_year = $1 AND month = $2 LIMIT 1', [fy, m]);
    if (ex.length) await run('UPDATE period_lockings SET is_locked = $1, locked_by = $2, updated_at = $3 WHERE id = $4', [locked, userId, ts, ex[0].id]);
    else await run('INSERT INTO period_lockings (fiscal_year, month, is_locked, locked_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$5)', [fy, m, locked, userId, ts]);
  }
}

export const GET = api(async () => withDb(async (run) => {
  const cl = await run(`SELECT fiscal_year, is_closed, CAST(closed_at AS text) AS closed_at, notes FROM fiscal_year_closings`);
  const map = new Map(cl.map((c) => [c.fiscal_year, c]));
  const out = [];
  for (const fy of fiscalYearList(2023)) {
    const [from, to] = fyBounds(fy.value);
    const p = n((await run(`SELECT COUNT(*) AS c FROM vouchers WHERE status = 'Pending' AND voucher_date BETWEEN $1 AND $2`, [from, to]))[0].c);
    const c = map.get(fy.value);
    out.push({ ...fy, closed: !!c && c.is_closed === true, closed_at: c?.closed_at || null, notes: c?.notes || null, ended: to < new Date().toISOString().slice(0, 10), pendingVouchers: p });
  }
  return json({ rows: out });
}));

export const POST = api(async (req, { user }) => {
  const { fiscal_year, notes } = await body(req);
  if (!/^\d{4}-\d{4}$/.test(fiscal_year || '')) throw new HttpError(422, 'fiscal_year is required');
  const [, end] = fyBounds(fiscal_year);
  if (end >= new Date().toISOString().slice(0, 10)) throw new HttpError(422, 'Cannot close a fiscal year that has not ended yet.');
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const ex = (await r('SELECT id, is_closed FROM fiscal_year_closings WHERE fiscal_year = $1 LIMIT 1', [fiscal_year]))[0];
    if (ex?.is_closed) throw new HttpError(409, `Fiscal year ${fiscal_year} is already closed.`);
    const ts = nowTs();
    if (ex) await r('UPDATE fiscal_year_closings SET is_closed = true, closed_at = $1, closed_by_user_id = $2, notes = $3, updated_at = $1 WHERE id = $4', [ts, user.id, notes || null, ex.id]);
    else await r('INSERT INTO fiscal_year_closings (fiscal_year, is_closed, closed_at, closed_by_user_id, notes, created_at, updated_at) VALUES ($1,true,$2,$3,$4,$2,$2)', [fiscal_year, ts, user.id, notes || null]);
    await setLocks(r, fiscal_year, true, user.id);
    await logActivity(r, user, ip(req), 'close_year', 'fiscal_year_closings', null, `Closed fiscal year ${fiscal_year}`);
    return { ok: true };
  })));
}, { need: 'super' });

export const DELETE = api(async (req, { query, user }) => {
  const fy = query.fy;
  if (!/^\d{4}-\d{4}$/.test(fy || '')) throw new HttpError(422, 'fy is required');
  return withDb(async (run, tx) => json(await tx(async (r) => {
    await r('UPDATE fiscal_year_closings SET is_closed = false, updated_at = $1 WHERE fiscal_year = $2', [nowTs(), fy]);
    await setLocks(r, fy, false, user.id);
    await logActivity(r, user, ip(req), 'reopen_year', 'fiscal_year_closings', null, `Reopened fiscal year ${fy}`);
    return { ok: true };
  })));
}, { need: 'super' });
