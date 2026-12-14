import { cookies } from 'next/headers';
import { api, json } from '@/lib/http';
import { COOKIE } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const POST = api(async () => {
  cookies().set(COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return json({ ok: true });
}, { public: true });
