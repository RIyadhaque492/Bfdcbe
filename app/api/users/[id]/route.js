import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { HttpError, nowTs } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';
const TYPES = ['super_admin', 'admin', 'employee'];

export const PUT = api(async (req, { params, user }) => {
  const d = await body(req);
  if (d.type && !TYPES.includes(d.type)) throw new HttpError(422, 'Invalid role');
  return withDb(async (run) => {
    const u = (await run('SELECT id FROM users WHERE id = $1', [params.id]))[0];
    if (!u) throw new HttpError(404, 'User not found');
    if (+params.id === user.id && d.type && d.type !== 'super_admin') throw new HttpError(422, 'You cannot remove your own Super Admin role');
    const sets = [], p = [];
    for (const k of ['name', 'type']) if (d[k]) { p.push(d[k]); sets.push(`${k} = $${p.length}`); }
    if (d.email) { p.push(d.email.trim().toLowerCase()); sets.push(`email = $${p.length}`); }
    if (d.password) { if (String(d.password).length < 8) throw new HttpError(422, 'Password must be at least 8 characters'); p.push(hashPassword(d.password)); sets.push(`password = $${p.length}`); }
    if (!sets.length) return json({ ok: true });
    p.push(nowTs()); sets.push(`updated_at = $${p.length}`);
    p.push(params.id);
    await run(`UPDATE users SET ${sets.join(', ')} WHERE id = $${p.length}`, p);
    await logActivity(run, user, ip(req), 'update', 'users', +params.id, `Updated user #${params.id}`);
    return json({ ok: true });
  });
}, { need: 'super' });

export const DELETE = api(async (req, { params, user }) => {
  if (+params.id === user.id) throw new HttpError(422, 'You cannot delete your own account');
  return withDb(async (run) => {
    await run('DELETE FROM users WHERE id = $1', [params.id]);
    await logActivity(run, user, ip(req), 'delete', 'users', +params.id, `Deleted user #${params.id}`);
    return json({ ok: true });
  });
}, { need: 'super' });
