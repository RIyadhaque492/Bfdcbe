import { RES } from '@/lib/resources';
import { HttpError } from '@/lib/util';
import { canUpdate, canDelete } from '@/lib/auth';

export function cfgOf(resource) {
  const c = RES[resource];
  if (!c) throw new HttpError(404, 'Unknown resource');
  return c;
}

export function clean(cfg, d) {
  const out = {};
  for (const col of cfg.cols) {
    if (!(col in d)) continue;
    let v = d[col];
    if (typeof v === 'string') v = v.trim();
    if (v === '') v = null;
    if (cfg.bools?.includes(col)) v = v === true || v === 'true' || v === 1 || v === '1';
    out[col] = v;
  }
  for (const r of cfg.required || []) if (out[r] === undefined || out[r] === null || out[r] === '') throw new HttpError(422, `${r.replace(/_/g, ' ')} is required`);
  return out;
}

export function assertWrite(cfg, user, kind) {
  if (cfg.userScoped) return; // personal items (saved filters) are managed by their owner
  if (kind === 'create' && cfg.create !== 'update') return;
  if (kind === 'delete' ? !canDelete(user) : !canUpdate(user)) throw new HttpError(403, kind === 'delete' ? 'Only Super Admin can delete' : 'Only Super Admin and Admin can do this');
}
