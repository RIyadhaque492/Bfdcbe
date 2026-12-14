import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { cfgOf, clean, assertWrite } from '@/lib/crud';
import { HttpError, nowTs } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { params }) => {
  const cfg = cfgOf(params.resource);
  return withDb(async (run) => {
    const select = (cfg.select || 't.*') + (cfg.dates || []).map((d) => `, CAST(t.${d} AS text) AS ${d}`).join('');
    const row = (await run(`SELECT ${select} FROM ${cfg.from} WHERE t.id = $1`, [params.id]))[0];
    if (!row) throw new HttpError(404, 'Not found');
    return json(row);
  });
});

export const PUT = api(async (req, { params, user }) => {
  const cfg = cfgOf(params.resource);
  assertWrite(cfg, user, 'update');
  const d = clean(cfg, await body(req));
  return withDb(async (run, tx) => {
    await tx(async (r) => {
      const old = (await r(`SELECT * FROM ${cfg.table} WHERE id = $1`, [params.id]))[0];
      if (!old) throw new HttpError(404, 'Not found');
      if (cfg.userScoped && old[cfg.userScoped] !== user.id) throw new HttpError(403, 'Not yours');
      if (cfg.beforeSave) await cfg.beforeSave(r, d, +params.id);
      const cols = Object.keys(d);
      if (cols.length) await r(`UPDATE ${cfg.table} SET ${cols.map((c, i) => `"${c}" = $${i + 1}`).join(', ')}, updated_at = $${cols.length + 1} WHERE id = $${cols.length + 2}`, [...cols.map((c) => d[c]), nowTs(), params.id]);
      if (cfg.afterUpdate) await cfg.afterUpdate(r, +params.id, d, old);
      await logActivity(r, user, ip(req), 'update', cfg.table, +params.id, `Updated ${cfg.table} #${params.id}`);
    });
    return json({ ok: true });
  });
});

export const DELETE = api(async (req, { params, user }) => {
  const cfg = cfgOf(params.resource);
  assertWrite(cfg, user, 'delete');
  return withDb(async (run, tx) => {
    await tx(async (r) => {
      if (cfg.userScoped) { const o = (await r(`SELECT ${cfg.userScoped} AS u FROM ${cfg.table} WHERE id = $1`, [params.id]))[0]; if (o && o.u !== user.id) throw new HttpError(403, 'Not yours'); }
      if (cfg.beforeDelete) await cfg.beforeDelete(r, +params.id);
      await r(`DELETE FROM ${cfg.table} WHERE id = $1`, [params.id]);
      await logActivity(r, user, ip(req), 'delete', cfg.table, +params.id, `Deleted ${cfg.table} #${params.id}`);
    });
    return json({ ok: true });
  });
});
