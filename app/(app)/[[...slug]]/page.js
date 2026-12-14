import Screen from '@/components/Screen';

export const dynamic = 'force-dynamic';

export default function Page({ params }) {
  return <Screen slug={(params.slug || []).join('/')} />;
}
