import { api, json } from '@/lib/http';
import { withDb } from '@/lib/db';
import { fiscalYearList } from '@/lib/util';
import { defaultFY, fyCounts } from '@/lib/fy';
import { VOUCHER_TYPES } from '@/lib/vouchers';
import { canDelete, canUpdate } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Everything forms need for dropdowns / autocomplete in a single request.
export const GET = api(async (req, { user }) => withDb(async (run) => {
  const heads = await run(
    `SELECT a.id, a.ac_head_name_eng AS name, a.is_status AS status, c.account_name AS control, s.account_name AS subsidiary, s.accounts_group AS grp
     FROM ac_head a LEFT JOIN control_ac c ON c.id = a.control_ac_id LEFT JOIN subsidiary_ac s ON s.id = c.subsidiary_ac_id ORDER BY a.ac_head_name_eng`
  );
  const controls = await run(`SELECT c.id, c.account_name AS name, s.account_name AS subsidiary FROM control_ac c LEFT JOIN subsidiary_ac s ON s.id = c.subsidiary_ac_id ORDER BY c.account_name`);
  const subs = await run(`SELECT id, account_name AS name, accounts_group AS grp FROM subsidiary_ac ORDER BY accounts_group, account_name`);
  const parties = await run(`SELECT id, name FROM party ORDER BY name`);
  const books = await run(`SELECT id, bank_name, account_no, book_no FROM cheque_books ORDER BY id DESC`);
  const cats = await run(`SELECT id, name, default_useful_life, depreciation_method FROM asset_categories ORDER BY name`);
  return json({
    user: { id: user.id, name: user.name, email: user.email, type: user.type, canUpdate: canUpdate(user), canDelete: canDelete(user) },
    voucherTypes: VOUCHER_TYPES, fiscalYears: fiscalYearList(2023), currentFY: await defaultFY(run), fyCounts: await fyCounts(run), heads, controls, subs, parties, chequeBooks: books, assetCategories: cats,
  });
}));
