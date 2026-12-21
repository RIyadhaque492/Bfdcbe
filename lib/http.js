import { NextResponse } from 'next/server';
import { currentUser, canDelete, canUpdate } from '@/lib/auth';
import { HttpError } from '@/lib/util';

export const json = (data, status = 200) => NextResponse.json(data, { status });

/**
 * Wrap a route handler: auth, optional permission ('update' | 'delete' | 'super'), error -> JSON.
 *   export const GET = api(async (req, { user, params, query }) => json(...), { need: 'update' })
 */
export function api(handler, opts = {}) {
  return async (req, ctx = {}) => {
    try {
      const user = opts.public ? null : await currentUser();
      if (!opts.public && !user) throw new HttpError(401, 'Not signed in');
      if (opts.need === 'update' && !canUpdate(user)) throw new HttpError(403, 'Only Super Admin and Admin can do this');
      if (opts.need === 'delete' && !canDelete(user)) throw new HttpError(403, 'Only Super Admin can delete');
      if (opts.need === 'super' && user.type !== 'super_admin') throw new HttpError(403, 'Super Admin only');
      const query = Object.fromEntries(new URL(req.url).searchParams.entries());
      return await handler(req, { user, params: ctx.params || {}, query });
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      return json({ error: status >= 500 ? 'Server error: ' + e.message : e.message }, status);
    }
  };
}

export async function body(req) {
  try { return await req.json(); } catch { throw new HttpError(400, 'Invalid JSON body'); }
}

export const ip = (req) => req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
