import { api, json } from '@/lib/http';
import { withDb } from '@/lib/db';
import * as A from '@/lib/accounting';
import { HttpError, currentFY, fyBounds, requireDates, isDate } from '@/lib/util';

export const dynamic = 'force-dynamic';

const need = (v, label) => { if (!v) throw new HttpError(422, `${label} is required`); return v; };

const REPORTS = {
  'chart-of-accounts': (run) => A.chartOfAccounts(run),
  'trial-balance': (run, d) => A.trialBalance(run, d.from, d.to),
  'ac-head-ledger': (run, d, q) => A.acHeadLedger(run, need(q.head, 'head'), d.from, d.to),
  'control-ledger': (run, d, q) => A.controlLedger(run, need(q.control, 'control'), d.from, d.to),
  'sub-ledger': (run, d, q) => A.subLedger(run, need(q.sub, 'sub'), d.from, d.to),
  'party-ledger': (run, d, q) => A.partyLedger(run, need(q.party, 'party'), d.from, d.to),
  'all-party-ledger': (run, d) => A.allPartyLedger(run, d.from, d.to),
  'control-summary': (run, d) => A.controlSummary(run, d.from, d.to),
  'control-balance': (run, d) => A.controlBalance(run, d.from, d.to),
  trading: (run, d) => A.tradingAccount(run, d.from, d.to),
  'profit-loss': (run, d) => A.profitLoss(run, d.from, d.to),
  'balance-sheet': (run, d) => A.balanceSheet(run, d.from, d.to),
  'bank-book': (run, d, q) => A.bankBook(run, d.from, d.to, q.head),
  'voucher-by-date': (run, d) => A.voucherByDate(run, d.from, d.to),
  'cancelled-vouchers': (run, d) => A.cancelledVouchers(run, d.from, d.to),
  'budget-vs-actual': (run, d, q) => A.budgetVsActual(run, q.fy || currentFY()),
  aging: (run, d, q) => A.aging(run, isDate(q.as_of) ? q.as_of : d.to, q.kind === 'ap' ? 'ap' : 'ar'),
  'party-outstanding': (run, d, q) => A.partyOutstanding(run, isDate(q.as_of) ? q.as_of : d.to),
  mis: (run, d, q) => A.misReport(run, q.fy || currentFY()),
  tax: (run, d, q) => A.taxReport(run, q.fy || currentFY()),
  'profit-margin': (run, d) => A.profitMargin(run, d.from, d.to),
  integrity: (run) => A.integrityCheck(run),
};
const NO_DATES = new Set(['chart-of-accounts', 'budget-vs-actual', 'mis', 'tax', 'integrity']);

export const GET = api(async (req, { params, query }) => {
  const fn = REPORTS[params.name];
  if (!fn) throw new HttpError(404, 'Unknown report');
  const [fFrom, fTo] = fyBounds(currentFY());
  const d = { from: query.start_date || fFrom, to: query.end_date || fTo };
  if (!NO_DATES.has(params.name)) requireDates(d.from, d.to);
  return withDb(async (run) => json({ report: params.name, from: d.from, to: d.to, ...(await fn(run, d, query)) }));
});
