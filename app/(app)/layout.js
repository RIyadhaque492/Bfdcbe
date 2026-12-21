import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { withDb } from '@/lib/db';
import { defaultFY } from '@/lib/fy';
import AppShell from '@/components/AppShell';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  let fy = null;
  try { fy = await withDb((run) => defaultFY(run)); } catch { /* database unreachable: fall back to today's fiscal year */ }
  return <AppShell user={{ name: user.name, type: user.type }} defaultFY={fy}>{children}</AppShell>;
}
