'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { NAV } from '@/components/nav';
import { MetaCtx, HeadList } from '@/components/ui';
import { call, setDefaultFY } from '@/lib/client';

export default function AppShell({ user, defaultFY, children }) {
  setDefaultFY(defaultFY); // before children render, so every screen opens on a fiscal year that has data
  const path = usePathname() || '/';
  const router = useRouter();
  const [meta, setMeta] = useState(null);
  const [open, setOpen] = useState(false);
  const slug = path.replace(/^\//, '') || 'dashboard';
  const [closed, setClosed] = useState({});

  const reload = () => call('/api/meta').then(setMeta).catch(() => {});
  useEffect(() => { reload(); }, []);
  useEffect(() => { setOpen(false); }, [path]);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login'); router.refresh();
  }

  return (
    <MetaCtx.Provider value={{ meta, reload }}>
      <div className="shell">
        <aside className={`side ${open ? 'open' : ''}`}>
          <div className="brand">BFDC Accounting<small>Fisheries Development Corporation</small></div>
          {NAV.filter((g) => !g.admin || user.type === 'super_admin').map((g) => {
            const active = g.items.some(([s]) => s === slug);
            const isOpen = !closed[g.group] || active;
            return (
              <div key={g.group}>
                <button className="ng" onClick={() => setClosed({ ...closed, [g.group]: isOpen })}><span>{g.group}</span><span>{isOpen ? '▾' : '▸'}</span></button>
                {isOpen && g.items.map(([s, label]) => <Link key={s} href={`/${s}`} className={slug === s ? 'on' : ''}>{label}</Link>)}
              </div>
            );
          })}
        </aside>
        <div className="main">
          <div className="top">
            <button className="btn alt sm burger" onClick={() => setOpen(!open)} aria-label="Menu">☰ Menu</button>
            <span style={{ flex: 1 }} />
            <div className="who">
              <span>{user.name} <span className="tag">{String(user.type).replace('_', ' ')}</span></span>
              <Link href="/profile">Profile</Link>
              <button className="btn alt sm" onClick={logout}>Sign out</button>
            </div>
          </div>
          <div className="page"><HeadList />{children}</div>
        </div>
      </div>
    </MetaCtx.Provider>
  );
}
