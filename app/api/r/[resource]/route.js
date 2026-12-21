import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { cfgOf, clean, assertWrite } from '@/lib/crud';
import { HttpError, n, nowTs } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { params, query, user }) => {
  const cfg = cfgOf(params.resource);
  return withDb(async (run) => {
    const w = [], p = [];
    if (query.q && cfg.search?.length) {
      p.push(`%${query.q.toLowerCase()}%`);
      w.push('(' + cfg.search.map((c) => `LOWER(COALESCE(CAST(${c} AS text),'')) LIKE $${p.length}`).join(' OR ') + ')');
    }
    for (const [k, col] of Object.entries(cfg.filters || {})) if (query[k] !== undefined && query[k] !== '') { p.push(query[k]); w.push(`${col} = $${p.length}`); }
    if (cfg.userScoped) { p.push(user.id); w.push(`t.${cfg.userScoped} = $${p.length}`); }
    const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
    const limit = Math.min(Math.max(+query.limit || 50, 1), 2000), page = Math.max(+query.page || 1, 1);
    const select = (cfg.select || 't.*') + (cfg.dates || []).map((d) => `, CAST(t.${d} AS text) AS ${d}`).join('');
    const total = n((await run(`SELECT COUNT(*) AS c FROM ${cfg.from} ${where}`, p))[0].c);
    const rows = await run(`SELECT ${select} FROM ${cfg.from} ${where} ORDER BY ${cfg.order} LIMIT ${limit} OFFSET ${(page - 1) * limit}`, p);
    return json({ rows, total, page, limit });
  });
});

export const POST = api(async (req, { params, user }) => {
  const cfg = cfgOf(params.resource);
  if (cfg.noCreate) throw new HttpError(405, 'Not creatable here');
  assertWrite(cfg, user, 'create');
  const d = clean(cfg, await body(req));
  return withDb(async (run, tx) => {
    const created = await tx(async (r) => {
      if (cfg.beforeSave) await cfg.beforeSave(r, d, null);
      if (cfg.userScoped) d[cfg.userScoped] = user.id;
      const ts = nowTs();
      const cols = Object.keys(d);
      const q = `INSERT INTO ${cfg.table} (${cols.map((c) => `"${c}"`).join(',')}, created_at, updated_at) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}, $${cols.length + 1}, $${cols.length + 1}) RETURNING id`;
      const row = (await r(q, [...cols.map((c) => d[c]), ts]))[0];
      await logActivity(r, user, ip(req), 'create', cfg.table, row.id, `Created ${cfg.table} #${row.id}`);
      return row;
    });
    return json({ id: created.id }, 201);
  });
});
