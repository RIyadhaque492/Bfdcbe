'use client';
import { useState } from 'react';
import { call } from '@/lib/client';
import ResourceScreen from '@/components/screens/ResourceScreen';
import { Modal, Input, Err, useMeta } from '@/components/ui';

const cfg = {
  title: 'Cheque Management', sub: 'Create a cheque book (every leaf is generated), then track each cheque: new → issued → cleared / cancelled.', resource: 'cheques', noCreate: true,
  fields: [{ key: 'issue_date', label: 'Issue date', type: 'date' }, { key: 'payee', label: 'Payee', cls: 'wide' }, { key: 'amount', label: 'Amount', type: 'number' },
    { key: 'status', label: 'Status', type: 'select', options: ['new', 'issued', 'cleared', 'cancelled', 'stopped'] }, { key: 'cleared_date', label: 'Cleared date', type: 'date' }, { key: 'notes', label: 'Notes', type: 'textarea', cls: 'wide' }],
  columns: [{ key: 'bank_name', label: 'Bank' }, { key: 'account_no', label: 'Account' }, { key: 'cheque_number', label: 'Cheque no.' }, { key: 'issue_date', label: 'Issued' }, { key: 'payee', label: 'Payee' },
    { key: 'amount', label: 'Amount', num: true }, { key: 'status', label: 'Status' }, { key: 'cleared_date', label: 'Cleared' }],
  filters: [{ key: 'cheque_book_id', label: 'Cheque book', from: 'books' }, { key: 'status', label: 'Status', options: ['new', 'issued', 'cleared', 'cancelled', 'stopped'] }],
};

export default function Cheques() {
  const { meta, reload } = useMeta();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ bank_name: '', account_no: '', book_no: '', start_number: '', end_number: '' });
  const [err, setErr] = useState('');
  const [key, setKey] = useState(0);
  async function create(e) {
    e.preventDefault(); setErr('');
    try { await call('/api/cheque-books', { method: 'POST', body: f }); setOpen(false); reload(); setKey(key + 1); } catch (e2) { setErr(e2.message); }
  }
  return (
    <>
      <ResourceScreen key={key} cfg={cfg} headerActions={meta?.user?.canUpdate && <button className="btn" onClick={() => setOpen(true)}>+ New cheque book</button>} />
      {open && <Modal title="New cheque book" onClose={() => setOpen(false)}><Err>{err}</Err><form onSubmit={create}>
        <div className="row">
          <Input label="Bank name" required value={f.bank_name} onChange={(e) => setF({ ...f, bank_name: e.target.value })} />
          <Input label="Account no." required value={f.account_no} onChange={(e) => setF({ ...f, account_no: e.target.value })} />
          <Input label="Book no." value={f.book_no} onChange={(e) => setF({ ...f, book_no: e.target.value })} />
          <Input label="First cheque number" type="number" required value={f.start_number} onChange={(e) => setF({ ...f, start_number: e.target.value })} />
          <Input label="Last cheque number" type="number" required value={f.end_number} onChange={(e) => setF({ ...f, end_number: e.target.value })} />
        </div><button className="btn">Create book and leaves</button></form></Modal>}
    </>
  );
}
