import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, n, nowTs, round2, fyBounds } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

// Run yearly depreciation for a fiscal year (straight line or double-declining). Safe to re-run: skips assets already done for that year.
export const POST = api(async (req, { user }) => {
  const { fiscal_year } = await body(req);
  if (!/^\d{4}-\d{4}$/.test(fiscal_year || '')) throw new HttpError(422, 'fiscal_year like 2025-2026 is required');
  const [, end] = fyBounds(fiscal_year);
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const assets = await r(`SELECT id, CAST(purchase_date AS text) AS purchase_date, purchase_cost, useful_life, salvage_value, depreciation_method, accumulated_depreciation FROM fixed_assets WHERE status = 'active'`);
    const done = new Set((await r('SELECT asset_id FROM asset_depreciation WHERE fiscal_year = $1', [fiscal_year])).map((x) => x.asset_id));
    let count = 0, total = 0;
    for (const a of assets) {
      if (done.has(a.id) || a.purchase_date > end) continue;
      const cost = n(a.purchase_cost), salv = n(a.salvage_value), acc = n(a.accumulated_depreciation), life = Math.max(1, n(a.useful_life));
      const room = cost - salv - acc;
      if (room <= 0.004) continue;
      let amt = a.depreciation_method === 'declining_balance' ? (cost - acc) * (2 / life) : (cost - salv) / life;
      const fyStart = +fiscal_year.slice(0, 4);
      if (a.purchase_date >= `${fyStart}-07-01`) { // first year: pro-rata by months owned
        const m = +a.purchase_date.slice(5, 7);
        const months = m >= 7 ? 12 - (m - 7) : 6 - m + 1;
        amt = (amt * months) / 12;
      }
      amt = round2(Math.min(amt, room));
      if (amt <= 0) continue;
      const after = round2(acc + amt), ts = nowTs();
      await r(`INSERT INTO asset_depreciation (asset_id, depreciation_date, amount, accumulated_after, fiscal_year, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$6)`, [a.id, end, amt, after, fiscal_year, ts]);
      await r('UPDATE fixed_assets SET accumulated_depreciation = $1, updated_at = $2 WHERE id = $3', [after, ts, a.id]);
      count++; total += amt;
    }
    await logActivity(r, user, ip(req), 'depreciate', 'fixed_assets', null, `Depreciation ${fiscal_year}: ${count} assets, ${round2(total)}`);
    return { fiscal_year, assets: count, total: round2(total) };
  })));
}, { need: 'update' });
