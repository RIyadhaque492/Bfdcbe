import { api, json, body } from '@/lib/http';
import { withDb } from '@/lib/db';
import { checkPassword, hashPassword } from '@/lib/auth';
import { HttpError, nowTs } from '@/lib/util';

export const dynamic = 'force-dynamic';

export const POST = api(async (req, { user }) => {
  const { current, password } = await body(req);
  if (!password || String(password).length < 8) throw new HttpError(422, 'New password must be at least 8 characters');
  return withDb(async (run) => {
    const u = (await run('SELECT password FROM users WHERE id = $1', [user.id]))[0];
    if (!u || !checkPassword(current || '', u.password)) throw new HttpError(403, 'Current password is incorrect');
    await run('UPDATE users SET password = $1, updated_at = $2 WHERE id = $3', [hashPassword(password), nowTs(), user.id]);
    return json({ ok: true });
  });
});
