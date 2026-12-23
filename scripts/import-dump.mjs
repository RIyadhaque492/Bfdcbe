// Imports the old Laravel/MariaDB dump into Neon.
//   npm run db:import -- path/to/bfdc_new_db.sql            (append)
//   npm run db:import -- path/to/bfdc_new_db.sql --truncate (wipe tables first)
//   npm run db:import -- path/to/bfdc_new_db.sql --dry      (parse only, no database)
import fs from 'node:fs';
import { parseDump, coerce, SKIP_TABLES } from './mysql-dump.mjs';
import { isLegacy, convertLegacy } from './legacy-convert.mjs';
try { process.loadEnvFile('.env.local'); } catch {}

const file = process.argv[2];
const dry = process.argv.includes('--dry');
const truncate = process.argv.includes('--truncate');
if (!file) { console.error('Usage: npm run db:import -- <dump.sql> [--truncate] [--dry]'); process.exit(1); }

const sql = fs.readFileSync(file, 'utf8');
const tables = {};
for (const st of parseDump(sql)) {
  if (SKIP_TABLES.has(st.table)) continue;
  const t = (tables[st.table] ||= { cols: st.cols, rows: [] });
  for (const r of st.rows) t.rows.push(coerce(st.table, st.cols, r));
}
console.log('Parsed:', Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.rows.length])));
if (isLegacy(tables)) {
  console.log('\nOLD database structure detected (voucher_entry / collection_entry). Converting to the new structure…');
  const { tables: conv, report } = convertLegacy(tables);
  for (const k of Object.keys(tables)) delete tables[k];
  Object.assign(tables, conv);
  console.log('Converted:', Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.rows.length])));
  if (Object.keys(report.skipped).length) console.log('Skipped rows:', report.skipped);
  if (report.unknownAccounts.size) console.log('Account names used in vouchers but missing from the account heads:', [...report.unknownAccounts].slice(0, 10));
  if (report.unbalanced.length) console.log(`Vouchers where Debit differs from Credit in the source: ${report.unbalanced.length}`, report.unbalanced.slice(0, 8));
  report.notes.forEach((n) => console.log('Note:', n));
}
if (dry) process.exit(0);

const { default: pg } = await import('pg');
const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set (put it in .env.local)'); process.exit(1); }
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();

const order = ['users','subsidiary_ac','control_ac','ac_head','office_chief','party','vouchers','voucher_entries','collections','collection_entries',
  'opening_balances','link_heads','budgets','cost_centers','tax_rates','period_lockings','fiscal_year_closings','invoices','invoice_items','advances',
  'advance_settlements','asset_categories','fixed_assets','asset_depreciation','cheque_books','cheques','bank_statements','bank_statement_lines',
  'attachments','saved_filters','scheduled_reports','activity_logs'];
const names = [...order.filter((t) => tables[t]), ...Object.keys(tables).filter((t) => !order.includes(t))];

try {
  await client.query('BEGIN');
  if (truncate) await client.query(`TRUNCATE ${names.map((n) => `"${n}"`).join(', ')} RESTART IDENTITY`);
  for (const name of names) {
    const { cols, rows } = tables[name];
    if (!rows.length) continue;
    const per = Math.max(1, Math.min(500, Math.floor(60000 / cols.length)));
    const colList = cols.map((c) => `"${c}"`).join(', ');
    for (let i = 0; i < rows.length; i += per) {
      const chunk = rows.slice(i, i + per);
      const params = [];
      const values = chunk.map((r) => `(${r.map((v) => { params.push(v); return `$${params.length}`; }).join(',')})`).join(',');
      await client.query(`INSERT INTO "${name}" (${colList}) OVERRIDING SYSTEM VALUE VALUES ${values}`, params);
    }
    if (cols.includes('id')) {
      await client.query(`SELECT setval(pg_get_serial_sequence('"${name}"','id'), COALESCE((SELECT MAX(id) FROM "${name}"),1), (SELECT MAX(id) FROM "${name}") IS NOT NULL)`);
    }
    console.log(`  ${name}: ${rows.length} rows`);
  }
  await client.query('COMMIT');
  console.log('Import finished.');
} catch (e) {
  await client.query('ROLLBACK');
  console.error('Import failed, rolled back:', e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
