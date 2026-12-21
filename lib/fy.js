import { n, currentFY, fyOfDate } from '@/lib/util';

// Fiscal year to open by default: the current FY if it has vouchers, otherwise the FY of the latest voucher
// (so a database whose newest data is older than today never opens on an empty year).
export async function defaultFY(run) {
  const cur = currentFY();
  const from = `${cur.slice(0, 4)}-07-01`, to = `${cur.slice(5, 9)}-06-30`;
  const inCur = await run('SELECT 1 AS x FROM vouchers WHERE voucher_date BETWEEN $1 AND $2 LIMIT 1', [from, to]);
  if (inCur.length) return cur;
  const m = (await run('SELECT CAST(MAX(voucher_date) AS text) AS d FROM vouchers'))[0];
  return m && m.d ? fyOfDate(String(m.d).slice(0, 10)) : cur;
}

// { '2023-2024': 3497, ... } number of vouchers per fiscal year
export async function fyCounts(run) {
  const rows = await run(
    `SELECT CASE WHEN CAST(SUBSTR(CAST(voucher_date AS text),6,2) AS integer) >= 7
                 THEN CAST(SUBSTR(CAST(voucher_date AS text),1,4) AS integer)
                 ELSE CAST(SUBSTR(CAST(voucher_date AS text),1,4) AS integer) - 1 END AS y, COUNT(*) AS c
     FROM vouchers WHERE voucher_date IS NOT NULL GROUP BY 1 ORDER BY 1`
  );
  return Object.fromEntries(rows.map((r) => [`${r.y}-${+r.y + 1}`, n(r.c)]));
}
