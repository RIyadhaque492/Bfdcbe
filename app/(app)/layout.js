import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import AppShell from '@/components/AppShell';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  return <AppShell user={{ name: user.name, type: user.type }}>{children}</AppShell>;
}
