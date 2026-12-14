// Field: { key, label, type: text|number|date|select|checkbox|textarea, options | from, required, cls }
// from: subs | controls | heads | fy | categories | books      Column: { key, label, num, render }
const GROUPS = ['Assets', 'Expenses', 'Income', 'Liabilities'];

export const CONFIGS = {
  subsidiary: {
    title: 'Subsidiary Accounts', resource: 'subsidiary-accounts', meta: true,
    fields: [{ key: 'account_id', label: 'Account ID' }, { key: 'accounts_group', label: 'Group', type: 'select', options: GROUPS, required: true }, { key: 'account_name', label: 'Account name', required: true, cls: 'wide' }],
    columns: [{ key: 'account_id', label: 'ID' }, { key: 'accounts_group', label: 'Group' }, { key: 'account_name', label: 'Name' }],
  },
  control: {
    title: 'Control Accounts', resource: 'control-accounts', meta: true,
    fields: [{ key: 'account_id', label: 'Account ID' }, { key: 'subsidiary_ac_id', label: 'Subsidiary account', type: 'select', from: 'subs', required: true }, { key: 'account_name', label: 'Control account name', required: true, cls: 'wide' }],
    columns: [{ key: 'account_id', label: 'ID' }, { key: 'subsidiary_name', label: 'Subsidiary' }, { key: 'accounts_group', label: 'Group' }, { key: 'account_name', label: 'Name' }],
    filters: [{ key: 'subsidiary_ac_id', label: 'Subsidiary', from: 'subs' }],
  },
  heads: {
    title: 'Accounts Head Setup', sub: 'The head NAME links vouchers to accounts. Renaming a head updates all its vouchers.', resource: 'account-heads', meta: true,
    fields: [
      { key: 'ac_head_id', label: 'Head ID' }, { key: 'control_ac_id', label: 'Control account', type: 'select', from: 'controls', required: true, cls: 'wide' },
      { key: 'ac_head_name_eng', label: 'Name (English)', required: true, cls: 'wide' }, { key: 'ac_head_name_ben', label: 'Name (Bangla)' },
      { key: 'opening_balance', label: 'Opening balance', type: 'number' }, { key: 'opening_balance_type', label: 'Opening type', type: 'select', options: ['dr', 'cr', 'on'] },
      { key: 'initialization_date', label: 'Initialization date', type: 'date' }, { key: 'is_status', label: 'Status', type: 'select', options: ['active', 'inactive'] },
    ],
    defaults: { is_status: 'active', opening_balance: 0, opening_balance_type: 'dr' },
    columns: [{ key: 'ac_head_id', label: 'ID' }, { key: 'ac_head_name_eng', label: 'Head' }, { key: 'control_name', label: 'Control A/C' }, { key: 'grp', label: 'Group' },
      { key: 'opening_balance', label: 'Opening', num: true }, { key: 'opening_balance_type', label: 'Dr/Cr' }, { key: 'is_status', label: 'Status' }],
    filters: [{ key: 'control_ac_id', label: 'Control A/C', from: 'controls' }, { key: 'is_status', label: 'Status', options: ['active', 'inactive'] }],
  },
  parties: {
    title: 'Party Setup', resource: 'parties', meta: true,
    fields: [
      { key: 'name', label: 'Name', required: true, cls: 'wide' }, { key: 'party_type', label: 'Type (e.g. Customer / Supplier)' }, { key: 'ledger_category', label: 'Ledger category' },
      { key: 'contact_person', label: 'Contact person' }, { key: 'contact_number', label: 'Contact number' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'vat_number', label: 'VAT / BIN' },
      { key: 'opening_balance', label: 'Opening balance', type: 'number' }, { key: 'opening_balance_type', label: 'Opening type', type: 'select', options: ['dr', 'cr'] }, { key: 'opening_balance_date', label: 'Opening date', type: 'date' },
      { key: 'address', label: 'Address', type: 'textarea', cls: 'wide' }, { key: 'description', label: 'Notes', type: 'textarea', cls: 'wide' },
    ],
    columns: [{ key: 'name', label: 'Name' }, { key: 'party_type', label: 'Type' }, { key: 'contact_person', label: 'Contact' }, { key: 'contact_number', label: 'Phone' }, { key: 'vat_number', label: 'VAT/BIN' }, { key: 'opening_balance', label: 'Opening', num: true }],
  },
  'office-chief': {
    title: 'Office Chief Setup', resource: 'office-chiefs',
    fields: [{ key: 'department', label: 'Department / office', required: true, cls: 'wide' }, { key: 'office_chief_code', label: 'Office chief code' }],
    columns: [{ key: 'department', label: 'Department' }, { key: 'office_chief_code', label: 'Code' }],
  },
  'cost-centers': {
    title: 'Cost Centers', resource: 'cost-centers',
    fields: [{ key: 'name', label: 'Name', required: true, cls: 'wide' }, { key: 'code', label: 'Code' }, { key: 'type', label: 'Type', type: 'select', options: ['department', 'project', 'location', 'other'] }],
    defaults: { type: 'department' }, columns: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Name' }, { key: 'type', label: 'Type' }],
  },
  'link-heads': {
    title: 'Link Heads Setup', sub: 'Key / value links used by reports (e.g. which head is the cash account).', resource: 'link-heads',
    fields: [{ key: 'key', label: 'Key', required: true }, { key: 'value', label: 'Value', type: 'textarea', cls: 'wide' }],
    columns: [{ key: 'key', label: 'Key' }, { key: 'value', label: 'Value' }],
  },
  'tax-rates': {
    title: 'Tax / VAT Rates', resource: 'tax-rates',
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'type', label: 'Type', type: 'select', options: ['vat', 'tax', 'ait', 'other'], required: true }, { key: 'rate', label: 'Rate %', type: 'number', required: true },
      { key: 'ac_head_id', label: 'Linked head', type: 'select', from: 'heads' }, { key: 'is_active', label: 'Active', type: 'checkbox' }],
    defaults: { type: 'vat', is_active: true },
    columns: [{ key: 'name', label: 'Name' }, { key: 'type', label: 'Type' }, { key: 'rate', label: 'Rate %', num: true }, { key: 'head_name', label: 'Head' }, { key: 'is_active', label: 'Active', render: (r) => (r.is_active ? 'Yes' : 'No') }],
  },
  budgets: {
    title: 'Budget Entry', sub: 'Budgeted amount per account head per fiscal year (see Reports → Budget vs Actual).', resource: 'budgets',
    fields: [{ key: 'fiscal_year', label: 'Fiscal year', type: 'select', from: 'fy', required: true }, { key: 'ac_head_id', label: 'Account head', type: 'select', from: 'heads', required: true, cls: 'wide' }, { key: 'budgeted_amount', label: 'Budget amount', type: 'number', required: true }],
    columns: [{ key: 'fiscal_year', label: 'FY' }, { key: 'head_name', label: 'Head' }, { key: 'budgeted_amount', label: 'Budget', num: true }],
    filters: [{ key: 'fiscal_year', label: 'Fiscal year', from: 'fy' }], defaultFilters: { fiscal_year: 'CURRENT_FY' },
  },
  'asset-categories': {
    title: 'Asset Categories', resource: 'asset-categories', meta: true,
    fields: [{ key: 'name', label: 'Name', required: true, cls: 'wide' }, { key: 'default_useful_life', label: 'Default life (years)', type: 'number' }, { key: 'depreciation_method', label: 'Method', type: 'select', options: [{ value: 'straight_line', label: 'Straight line' }, { value: 'declining_balance', label: 'Declining balance' }] }],
    defaults: { depreciation_method: 'straight_line' }, columns: [{ key: 'name', label: 'Name' }, { key: 'default_useful_life', label: 'Life (yrs)' }, { key: 'depreciation_method', label: 'Method' }],
  },
  'fixed-assets': {
    title: 'Fixed Assets', resource: 'fixed-assets', meta: true,
    fields: [
      { key: 'asset_code', label: 'Asset code', required: true }, { key: 'name', label: 'Name', required: true, cls: 'wide' }, { key: 'category_id', label: 'Category', type: 'select', from: 'categories', required: true },
      { key: 'purchase_date', label: 'Purchase date', type: 'date', required: true }, { key: 'purchase_cost', label: 'Cost', type: 'number', required: true }, { key: 'useful_life', label: 'Useful life (yrs)', type: 'number', required: true },
      { key: 'salvage_value', label: 'Salvage value', type: 'number' }, { key: 'depreciation_method', label: 'Method', type: 'select', options: [{ value: 'straight_line', label: 'Straight line' }, { value: 'declining_balance', label: 'Declining balance' }] },
      { key: 'location', label: 'Location' }, { key: 'status', label: 'Status', type: 'select', options: ['active', 'disposed', 'written_off'] }, { key: 'description', label: 'Description', type: 'textarea', cls: 'wide' },
    ],
    defaults: { status: 'active', depreciation_method: 'straight_line', salvage_value: 0 },
    columns: [{ key: 'asset_code', label: 'Code' }, { key: 'name', label: 'Asset' }, { key: 'category_name', label: 'Category' }, { key: 'purchase_date', label: 'Purchased' }, { key: 'purchase_cost', label: 'Cost', num: true },
      { key: 'accumulated_depreciation', label: 'Accum. dep.', num: true }, { key: 'nbv', label: 'Book value', num: true, render: (r) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2 }).format(r.purchase_cost - r.accumulated_depreciation) }, { key: 'status', label: 'Status' }],
    filters: [{ key: 'status', label: 'Status', options: ['active', 'disposed', 'written_off'] }],
  },
  advances: {
    title: 'Advance Management', resource: 'advances',
    fields: [{ key: 'advance_type', label: 'Type', type: 'select', options: ['employee', 'supplier', 'contractor', 'other'] }, { key: 'recipient_name', label: 'Recipient', required: true, cls: 'wide' }, { key: 'purpose', label: 'Purpose' },
      { key: 'advance_date', label: 'Date', type: 'date', required: true }, { key: 'amount', label: 'Amount', type: 'number', required: true }, { key: 'fiscal_year', label: 'Fiscal year', type: 'select', from: 'fy', required: true }, { key: 'notes', label: 'Notes', type: 'textarea', cls: 'wide' }],
    defaults: { advance_type: 'employee' },
    columns: [{ key: 'advance_date', label: 'Date' }, { key: 'recipient_name', label: 'Recipient' }, { key: 'advance_type', label: 'Type' }, { key: 'purpose', label: 'Purpose' }, { key: 'amount', label: 'Amount', num: true }, { key: 'settled_amount', label: 'Settled', num: true },
      { key: 'balance', label: 'Outstanding', num: true, render: (r) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2 }).format(r.amount - r.settled_amount) }, { key: 'status', label: 'Status' }],
    filters: [{ key: 'status', label: 'Status', options: ['pending', 'partial', 'settled'] }],
  },
  'saved-filters': {
    title: 'Saved Filters', sub: 'Your personal shortcuts to reports with preset parameters.', resource: 'saved-filters',
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'route_name', label: 'Report / page (e.g. reports/trial-balance)', required: true, cls: 'wide' }, { key: 'parameters', label: 'Parameters (JSON)', type: 'textarea', cls: 'wide', required: true }],
    defaults: { parameters: '{}' },
    columns: [{ key: 'name', label: 'Name' }, { key: 'route_name', label: 'Opens', render: (r) => <a href={`/${r.route_name}`}>{r.route_name}</a> }, { key: 'parameters', label: 'Parameters' }],
  },
  'scheduled-reports': {
    title: 'Scheduled Reports', sub: 'Stored schedules. Emailing needs a mail provider and a Vercel Cron job (see README).', resource: 'scheduled-reports',
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'route_name', label: 'Report', required: true }, { key: 'frequency', label: 'Frequency', type: 'select', options: ['daily', 'weekly', 'monthly'], required: true },
      { key: 'recipient_emails', label: 'Recipient emails (comma separated)', required: true, cls: 'wide' }, { key: 'parameters', label: 'Parameters (JSON)', type: 'textarea', cls: 'wide', required: true }, { key: 'is_active', label: 'Active', type: 'checkbox' }],
    defaults: { frequency: 'monthly', parameters: '{}', is_active: true },
    columns: [{ key: 'name', label: 'Name' }, { key: 'route_name', label: 'Report' }, { key: 'frequency', label: 'Frequency' }, { key: 'recipient_emails', label: 'Recipients' }, { key: 'is_active', label: 'Active', render: (r) => (r.is_active ? 'Yes' : 'No') }],
  },
};
