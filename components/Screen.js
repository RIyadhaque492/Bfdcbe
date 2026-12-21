'use client';
import Dashboard from '@/components/screens/Dashboard';
import { VoucherForm, VoucherView, VoucherList, ApprovalQueue, JournalMerge } from '@/components/screens/VoucherScreens';
import { CollectionForm, CollectionList, CashCollection } from '@/components/screens/CollectionScreens';
import ResourceScreen from '@/components/screens/ResourceScreen';
import ReportScreen, { REPORTS } from '@/components/screens/ReportScreen';
import { InvoiceList, InvoiceForm, InvoiceView } from '@/components/screens/Invoices';
import Cheques from '@/components/screens/Cheques';
import Advances from '@/components/screens/Advances';
import FixedAssets from '@/components/screens/FixedAssets';
import { BankStatements, BankStatementForm, BankStatementView } from '@/components/screens/BankRecon';
import { YearEnd, PeriodLocking, Users, ActivityLogs, BatchImport, Profile, SystemStatus } from '@/components/screens/Admin';
import { CONFIGS } from '@/components/resourceConfigs';
import { Err } from '@/components/ui';

const NOT_FOUND = <Err>Page not found.</Err>;

export default function Screen({ slug }) {
  const [a, b, c] = slug.split('/');
  switch (a) {
    case '': case 'dashboard': return <Dashboard />;
    case 'vouchers':
      if (!b) return <VoucherList />;
      if (b === 'new') return <VoucherForm />;
      return c === 'edit' ? <VoucherForm key={b} id={b} /> : <VoucherView key={b} id={b} />;
    case 'collections':
      if (!b) return <CollectionList />;
      if (b === 'new') return <CollectionForm />;
      return c === 'edit' ? <CollectionForm key={b} id={b} /> : NOT_FOUND;
    case 'cash-collection': return <CashCollection />;
    case 'journal-merge': return <JournalMerge />;
    case 'approval-queue': return <ApprovalQueue />;
    case 'setup': return CONFIGS[b] ? <ResourceScreen key={b} slug={b} /> : NOT_FOUND;
    case 'reports': return REPORTS[b] ? <ReportScreen key={b} slug={b} /> : NOT_FOUND;
    case 'invoices':
      if (!b) return <InvoiceList />;
      if (b === 'new') return <InvoiceForm />;
      return c === 'edit' ? <InvoiceForm key={b} id={b} /> : <InvoiceView key={b} id={b} />;
    case 'budgets': return <ResourceScreen slug="budgets" />;
    case 'asset-categories': return <ResourceScreen slug="asset-categories" />;
    case 'fixed-assets': return <FixedAssets />;
    case 'advances': return <Advances />;
    case 'cheques': return <Cheques />;
    case 'bank-reconciliation':
      if (!b) return <BankStatements />;
      if (b === 'new') return <BankStatementForm />;
      return <BankStatementView key={b} id={b} />;
    case 'period-locking': return <PeriodLocking />;
    case 'year-end': return <YearEnd />;
    case 'saved-filters': return <ResourceScreen slug="saved-filters" />;
    case 'scheduled-reports': return <ResourceScreen slug="scheduled-reports" />;
    case 'batch-import': return <BatchImport />;
    case 'users': return <Users />;
    case 'activity-logs': return <ActivityLogs />;
    case 'profile': return <Profile />;
    case 'status': return <SystemStatus />;
    default: return NOT_FOUND;
  }
}
