'use client';
import { useState } from 'react';
import Link from 'next/link';
import { call, currentFYClient } from '@/lib/client';
import { CONFIGS } from '@/components/resourceConfigs';
import ResourceScreen from '@/components/screens/ResourceScreen';
import { Modal, Err, FySelect, useMeta } from '@/components/ui';

export default function FixedAssets() {
  const { meta } = useMeta();
  const [open, setOpen] = useState(false);
  const [fy, setFy] = useState(currentFYClient());
  const [res, setRes] = useState('');
  const [err, setErr] = useState('');
  const [key, setKey] = useState(0);
  async function run() {
    setErr(''); setRes('');
    try { const out = await call('/api/fixed-assets/depreciate', { method: 'POST', body: { fiscal_year: fy } }); setRes(`Depreciated ${out.assets} asset(s), total ৳ ${out.total}`); setKey(key + 1); } catch (e) { setErr(e.message); }
  }
  return (
    <>
      <ResourceScreen key={key} cfg={CONFIGS['fixed-assets']} headerActions={<><Link className="btn alt" href="/asset-categories">Categories</Link>{meta?.user?.canUpdate && <button className="btn alt" onClick={() => setOpen(true)}>Run depreciation</button>}</>} />
      {open && <Modal title="Run yearly depreciation" onClose={() => setOpen(false)}><Err>{err}</Err>{res && <div className="okmsg">{res}</div>}
        <p>Straight-line or declining-balance depreciation for every active asset. Already-depreciated assets are skipped, so it is safe to re-run.</p>
        <div className="row"><FySelect value={fy} onChange={setFy} /><button className="btn" onClick={run}>Run for {fy}</button></div></Modal>}
    </>
  );
}
