// Parser for phpMyAdmin / mysqldump "INSERT INTO `table` (`cols`) VALUES (...),(...);" statements.
const ESC = { n: '\n', r: '\r', t: '\t', b: '\b', Z: '\x1a', '0': '' };

export const BOOLEAN_COLUMNS = {
  period_lockings: ['is_locked'],
  fiscal_year_closings: ['is_closed'],
  tax_rates: ['is_active'],
  scheduled_reports: ['is_active'],
  bank_statement_lines: ['reconciled'],
};
export const SKIP_TABLES = new Set(['migrations', 'failed_jobs', 'password_resets', 'personal_access_tokens']);

export function* parseDump(sql) {
  const re = /INSERT INTO `(\w+)` \(([^)]*)\) VALUES\s*/g;
  let m;
  while ((m = re.exec(sql))) {
    const table = m[1];
    const cols = m[2].split(',').map((s) => s.trim().replace(/`/g, ''));
    let i = re.lastIndex;
    const rows = [];
    for (;;) {
      while (i < sql.length && /\s/.test(sql[i])) i++;
      if (sql[i] !== '(') break;
      i++;
      const row = [];
      for (;;) {
        while (sql[i] === ' ') i++;
        const c = sql[i];
        let v;
        if (c === "'") {
          i++;
          let s = '';
          let start = i;
          for (;;) {
            const ch = sql[i];
            if (ch === '\\') {
              s += sql.slice(start, i);
              const n = sql[i + 1];
              s += n in ESC ? ESC[n] : n;
              i += 2;
              start = i;
            } else if (ch === "'") {
              if (sql[i + 1] === "'") {
                s += sql.slice(start, i) + "'";
                i += 2;
                start = i;
              } else {
                s += sql.slice(start, i);
                i++;
                break;
              }
            } else i++;
          }
          v = s;
        } else {
          let j = i;
          while (sql[j] !== ',' && sql[j] !== ')') j++;
          const t = sql.slice(i, j).trim();
          v = t === 'NULL' ? null : t;
          i = j;
        }
        row.push(v);
        if (sql[i] === ',') { i++; continue; }
        if (sql[i] === ')') { i++; break; }
        throw new Error(`Parse error in ${table} near: ${sql.slice(i, i + 40)}`);
      }
      rows.push(row);
      while (i < sql.length && /\s/.test(sql[i])) i++;
      if (sql[i] === ',') { i++; continue; }
      break;
    }
    re.lastIndex = i;
    yield { table, cols, rows };
  }
}

// MySQL zero dates are invalid in Postgres -> NULL. tinyint(1) -> boolean.
export function coerce(table, cols, row) {
  const bools = BOOLEAN_COLUMNS[table] || [];
  return row.map((v, k) => {
    if (v === null) return null;
    if (typeof v === 'string' && /^0000-00-00/.test(v)) return null;
    if (bools.includes(cols[k])) return v === '1' || v === 'true';
    return v;
  });
}
