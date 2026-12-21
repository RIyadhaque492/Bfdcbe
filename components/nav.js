// [slug, label]   admin:true => only Super Admin sees the group
export const NAV = [
  { group: 'Overview', items: [['dashboard', 'Dashboard']] },
  { group: 'Entry', items: [
    ['vouchers/new', 'Voucher Entry'], ['vouchers', 'Voucher Searching'], ['collections/new', 'Collection Entry'], ['collections', 'Collections'],
    ['cash-collection', 'Cash Collection Voucher'], ['journal-merge', 'Journal Voucher (merge)'], ['approval-queue', 'Approval Queue'], ['cheques', 'Cheque Management'],
  ] },
  { group: 'Account Setup', items: [
    ['setup/subsidiary', 'Subsidiary Accounts'], ['setup/control', 'Control Accounts'], ['setup/heads', 'Accounts Head Setup'], ['setup/parties', 'Party Setup'],
    ['setup/office-chief', 'Office Chief Setup'], ['setup/cost-centers', 'Cost Centers'], ['setup/link-heads', 'Link Heads Setup'], ['setup/tax-rates', 'Tax / VAT Rates'],
  ] },
  { group: 'Financial Reports', items: [
    ['reports/chart-of-accounts', 'Chart of Accounts'], ['reports/trial-balance', 'Trial Balance'], ['reports/ac-head-ledger', 'Account Head Ledger'], ['reports/control-ledger', 'Control A/C Ledger'],
    ['reports/sub-ledger', 'Subsidiary A/C Ledger'], ['reports/party-ledger', 'Party Ledger'], ['reports/all-party-ledger', 'All Party Ledger'], ['reports/control-summary', 'Control A/C Summary'],
    ['reports/control-balance', 'Control A/C Balance'], ['reports/trading', 'Trading Account'], ['reports/profit-loss', 'Profit & Loss'], ['reports/balance-sheet', 'Balance Sheet'],
    ['reports/bank-book', 'Bank Book'], ['reports/voucher-by-date', 'Voucher By Date'], ['reports/cancelled-vouchers', 'Cancelled Vouchers'], ['reports/profit-margin', 'Profit Margin'],
    ['reports/aging', 'AR / AP Aging'], ['reports/party-outstanding', 'Party Outstanding'], ['reports/mis', 'MIS Report'], ['reports/tax', 'Tax / VAT Report'],
    ['reports/budget-vs-actual', 'Budget vs Actual'], ['reports/integrity', 'Data Integrity Check'],
  ] },
  { group: 'Advanced', items: [
    ['invoices', 'Invoices'], ['budgets', 'Budget Entry'], ['fixed-assets', 'Fixed Assets'], ['asset-categories', 'Asset Categories'], ['advances', 'Advance Management'], ['bank-reconciliation', 'Bank Reconciliation'],
    ['period-locking', 'Period Locking'], ['year-end', 'Year-End Closing'],
  ] },
  { group: 'Extras', items: [['saved-filters', 'Saved Filters'], ['scheduled-reports', 'Scheduled Reports'], ['batch-import', 'Batch Import']] },
  { group: 'Administration', admin: true, items: [['users', 'Users'], ['activity-logs', 'Activity Logs'], ['status', 'System Status']] },
];
