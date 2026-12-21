import { HttpError, n } from '@/lib/util';

const count = async (run, sql, p) => n((await run(sql, p))[0].c);

// Generic CRUD resources served by /api/r/[resource]. `cols` = writable columns, `dates` = DATE columns returned as text.
export const RES = {
  'subsidiary-accounts': {
    table: 'subsidiary_ac', from: 'subsidiary_ac t', cols: ['account_id', 'accounts_group', 'account_name'], required: ['accounts_group', 'account_name'],
    search: ['t.account_name', 't.account_id', 't.accounts_group'], order: 't.accounts_group, t.account_name', create: 'update',
    beforeDelete: async (run, id) => { if (await count(run, 'SELECT COUNT(*) AS c FROM control_ac WHERE subsidiary_ac_id = $1', [id])) throw new HttpError(409, 'Delete or move its control accounts first'); },
  },
  'control-accounts': {
    table: 'control_ac', select: 't.*, s.account_name AS subsidiary_name', from: 'control_ac t LEFT JOIN subsidiary_ac s ON s.id = t.subsidiary_ac_id',
    cols: ['account_id', 'subsidiary_ac_id', 'accounts_group', 'account_name'], required: ['subsidiary_ac_id', 'account_name'],
    search: ['t.account_name', 't.account_id', 's.account_name'], order: 's.account_name, t.account_name', create: 'update', filters: { subsidiary_ac_id: 't.subsidiary_ac_id' },
    beforeSave: async (run, d) => { if (d.subsidiary_ac_id) { const s = (await run('SELECT accounts_group FROM subsidiary_ac WHERE id = $1', [d.subsidiary_ac_id]))[0]; if (s) d.accounts_group = s.accounts_group; } },
    beforeDelete: async (run, id) => { if (await count(run, 'SELECT COUNT(*) AS c FROM ac_head WHERE control_ac_id = $1', [id])) throw new HttpError(409, 'Delete or move its account heads first'); },
  },
  'account-heads': {
    table: 'ac_head', select: 't.*, c.account_name AS control_name, s.account_name AS subsidiary_name, s.accounts_group AS grp',
    from: 'ac_head t LEFT JOIN control_ac c ON c.id = t.control_ac_id LEFT JOIN subsidiary_ac s ON s.id = c.subsidiary_ac_id',
    cols: ['ac_head_id', 'control_ac_id', 'ac_head_name_eng', 'ac_head_name_ben', 'opening_balance', 'opening_balance_type', 'initialization_date', 'is_status'],
    required: ['control_ac_id', 'ac_head_name_eng'], dates: ['initialization_date'], search: ['t.ac_head_name_eng', 't.ac_head_name_ben', 't.ac_head_id', 'c.account_name'],
    order: 't.ac_head_name_eng', create: 'update', filters: { control_ac_id: 't.control_ac_id', is_status: 't.is_status' },
    beforeSave: async (run, d, id) => {
      if (d.ac_head_name_eng) {
        const dup = await run('SELECT id FROM ac_head WHERE ac_head_name_eng = $1 AND id <> $2 LIMIT 1', [d.ac_head_name_eng, id || 0]);
        if (dup.length) throw new HttpError(409, 'An account head with this name already exists (names are the link between vouchers and accounts).');
      }
    },
    // accounts are linked by NAME, so a rename must be cascaded to every table that stores the name
    afterUpdate: async (run, id, d, old) => {
      if (old && d.ac_head_name_eng && old.ac_head_name_eng !== d.ac_head_name_eng) {
        for (const [t, c] of [['voucher_entries', 'account_name'], ['collection_entries', 'account_name'], ['opening_balances', 'ac_head_name'], ['invoice_items', 'account_name']])
          await run(`UPDATE ${t} SET ${c} = $1 WHERE ${c} = $2`, [d.ac_head_name_eng, old.ac_head_name_eng]);
      }
    },
    beforeDelete: async (run, id) => {
      const h = (await run('SELECT ac_head_name_eng AS name FROM ac_head WHERE id = $1', [id]))[0];
      if (h && (await count(run, 'SELECT COUNT(*) AS c FROM voucher_entries WHERE account_name = $1', [h.name]))) throw new HttpError(409, 'This head has transactions. Mark it inactive instead of deleting.');
    },
  },
  parties: {
    table: 'party', from: 'party t', cols: ['name', 'email', 'contact_person', 'contact_number', 'vat_number', 'party_type', 'ledger_category', 'address', 'opening_balance_date', 'opening_balance_type', 'opening_balance', 'description'],
    required: ['name'], dates: ['opening_balance_date'], search: ['t.name', 't.contact_person', 't.contact_number', 't.ledger_category'], order: 't.name', filters: { party_type: 't.party_type' },
  },
  'office-chiefs': { table: 'office_chief', from: 'office_chief t', cols: ['department', 'office_chief_code'], required: ['department'], search: ['t.department', 't.office_chief_code'], order: 't.department', create: 'update' },
  'cost-centers': { table: 'cost_centers', from: 'cost_centers t', cols: ['name', 'code', 'type'], required: ['name'], search: ['t.name', 't.code'], order: 't.name', create: 'update' },
  'tax-rates': {
    table: 'tax_rates', select: 't.*, a.ac_head_name_eng AS head_name', from: 'tax_rates t LEFT JOIN ac_head a ON a.id = t.ac_head_id', cols: ['name', 'type', 'rate', 'ac_head_id', 'is_active'],
    required: ['name', 'type', 'rate'], bools: ['is_active'], search: ['t.name', 't.type'], order: 't.name', create: 'update',
  },
  budgets: {
    table: 'budgets', select: 't.*, a.ac_head_name_eng AS head_name', from: 'budgets t LEFT JOIN ac_head a ON a.id = t.ac_head_id', cols: ['fiscal_year', 'ac_head_id', 'budgeted_amount'],
    required: ['fiscal_year', 'ac_head_id', 'budgeted_amount'], search: ['a.ac_head_name_eng'], order: 't.fiscal_year DESC, a.ac_head_name_eng', filters: { fiscal_year: 't.fiscal_year' }, create: 'update',
  },
  'saved-filters': { table: 'saved_filters', from: 'saved_filters t', cols: ['name', 'route_name', 'parameters'], required: ['name', 'route_name'], search: ['t.name'], order: 't.name', userScoped: 'user_id' },
  'scheduled-reports': {
    table: 'scheduled_reports', from: 'scheduled_reports t', cols: ['name', 'route_name', 'parameters', 'frequency', 'recipient_emails', 'is_active'], required: ['name', 'route_name', 'frequency', 'recipient_emails'],
    bools: ['is_active'], search: ['t.name'], order: 't.name', create: 'update',
  },
  'asset-categories': { table: 'asset_categories', from: 'asset_categories t', cols: ['name', 'default_useful_life', 'depreciation_method'], required: ['name'], search: ['t.name'], order: 't.name', create: 'update' },
  'fixed-assets': {
    table: 'fixed_assets', select: 't.*, c.name AS category_name', from: 'fixed_assets t LEFT JOIN asset_categories c ON c.id = t.category_id',
    cols: ['category_id', 'asset_code', 'name', 'description', 'purchase_date', 'purchase_cost', 'useful_life', 'salvage_value', 'depreciation_method', 'location', 'status', 'disposal_date', 'disposal_value', 'notes'],
    required: ['category_id', 'asset_code', 'name', 'purchase_date', 'purchase_cost', 'useful_life'], dates: ['purchase_date', 'disposal_date'], search: ['t.name', 't.asset_code', 't.location'], order: 't.asset_code', filters: { status: 't.status', category_id: 't.category_id' },
  },
  advances: {
    table: 'advances', from: 'advances t', cols: ['advance_type', 'recipient_name', 'purpose', 'advance_date', 'amount', 'fiscal_year', 'notes', 'status'], required: ['recipient_name', 'advance_date', 'amount', 'fiscal_year'],
    dates: ['advance_date'], search: ['t.recipient_name', 't.purpose'], order: 't.advance_date DESC, t.id DESC', filters: { status: 't.status', fiscal_year: 't.fiscal_year', advance_type: 't.advance_type' },
  },
  cheques: {
    table: 'cheques', select: 't.*, b.bank_name, b.account_no', from: 'cheques t LEFT JOIN cheque_books b ON b.id = t.cheque_book_id',
    cols: ['issue_date', 'payee', 'amount', 'status', 'voucher_id', 'cleared_date', 'notes'], required: [], dates: ['issue_date', 'cleared_date'], search: ['t.cheque_number', 't.payee', 'b.bank_name'],
    order: 't.cheque_book_id, t.cheque_number', filters: { cheque_book_id: 't.cheque_book_id', status: 't.status' }, noCreate: true, create: 'update',
  },
  'cheque-books': { table: 'cheque_books', from: 'cheque_books t', cols: [], search: ['t.bank_name', 't.account_no', 't.book_no'], order: 't.id DESC', noCreate: true, create: 'update' },
  'link-heads': { table: 'link_heads', from: 'link_heads t', cols: ['key', 'value'], required: ['key'], search: ['t.key', 't.value'], order: 't.key', create: 'update' },
};
