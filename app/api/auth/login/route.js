import { cookies } from 'next/headers';
import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { signToken, checkPassword, COOKIE } from '@/lib/auth';
import { HttpError } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const POST = api(async (req) => {
  const { email, password } = await body(req);
  if (!email || !password) throw new HttpError(422, 'Email and password are required');
  return withDb(async (run) => {
    const u = (await run('SELECT id, name, email, type, password FROM users WHERE LOWER(email) = $1 LIMIT 1', [String(email).trim().toLowerCase()]))[0];
    if (!u || !checkPassword(password, u.password)) throw new HttpError(401, 'Invalid email or password');
    const token = await signToken(u);
    cookies().set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 12 });
    await logActivity(run, u, ip(req), 'login', 'users', u.id, 'User logged in');
    return json({ id: u.id, name: u.name, email: u.email, type: u.type });
  });
}, { public: true });
