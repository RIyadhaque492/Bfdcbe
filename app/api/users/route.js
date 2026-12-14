import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { HttpError, nowTs } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';
const TYPES = ['super_admin', 'admin', 'employee'];

export const GET = api(async () => withDb(async (run) => json({ rows: await run('SELECT id, name, email, type, created_at FROM users ORDER BY id') })), { need: 'super' });

export const POST = api(async (req, { user }) => {
  const d = await body(req);
  if (!d.name || !d.email || !TYPES.includes(d.type)) throw new HttpError(422, 'Name, email and a valid role are required');
  if (!d.password || String(d.password).length < 8) throw new HttpError(422, 'Password must be at least 8 characters');
  return withDb(async (run) => {
    const ex = await run('SELECT id FROM users WHERE LOWER(email) = $1', [d.email.trim().toLowerCase()]);
    if (ex.length) throw new HttpError(409, 'A user with this email already exists');
    const ts = nowTs();
    const u = (await run('INSERT INTO users (name, email, type, password, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$5) RETURNING id', [d.name.trim(), d.email.trim().toLowerCase(), d.type, hashPassword(d.password), ts]))[0];
    await logActivity(run, user, ip(req), 'create', 'users', u.id, `Created user ${d.email}`);
    return json({ id: u.id }, 201);
  });
}, { need: 'super' });
