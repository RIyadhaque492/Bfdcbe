'use client';
import { useState } from 'react';
import { call, today, money } from '@/lib/client';
import { CONFIGS } from '@/components/resourceConfigs';
import ResourceScreen from '@/components/screens/ResourceScreen';
import { Modal, Input, Err, Table, useApi } from '@/components/ui';

function Settlements({ id }) {
  const { data } = useApi(`/api/advances/${id}/settlements`);
  return <Table rows={data?.rows || []} empty="No settlements yet." cols={[{ key: 'settlement_date', label: 'Date' }, { key: 'amount', label: 'Amount', num: true }, { key: 'notes', label: 'Notes' }]} />;
}

export default function Advances() {
  const [modal, setModal] = useState(null); // { adv, reload, history }
  const [f, setF] = useState({ settlement_date: today(), amount: '', notes: '' });
  const [err, setErr] = useState('');
  async function settle(e) {
    e.preventDefault(); setErr('');
    try { await call(`/api/advances/${modal.adv.id}/settle`, { method: 'POST', body: f }); modal.reload(); setModal(null); } catch (e2) { setErr(e2.message); }
  }
  const actions = (r, reload) => (
    <>
      {r.status !== 'settled' && <button className="btn sm" onClick={() => { setModal({ adv: r, reload }); setF({ settlement_date: today(), amount: String(r.amount - r.settled_amount), notes: '' }); setErr(''); }}>Settle</button>}
      <button className="btn alt sm" onClick={() => setModal({ adv: r, reload, history: true })}>History</button>
    </>
  );
  return (
    <>
      <ResourceScreen cfg={CONFIGS.advances} rowActions={actions} />
      {modal && !modal.history && <Modal title={`Settle advance — ${modal.adv.recipient_name}`} onClose={() => setModal(null)}><Err>{err}</Err>
        <p>Outstanding: ৳ {money(modal.adv.amount - modal.adv.settled_amount)}</p>
        <form onSubmit={settle}><div className="row"><Input label="Date" type="date" required value={f.settlement_date} onChange={(e) => setF({ ...f, settlement_date: e.target.value })} /><Input label="Amount" type="number" step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /><Input label="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div><button className="btn">Save settlement</button></form></Modal>}
      {modal?.history && <Modal title={`Settlements — ${modal.adv.recipient_name}`} onClose={() => setModal(null)}><Settlements id={modal.adv.id} /></Modal>}
    </>
  );
}
