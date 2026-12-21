'use client';
import { HeadInput } from '@/components/ui';
import { money } from '@/lib/client';

export const sumLines = (l) => Math.round(l.reduce((s, x) => s + (Number(x.amount) || 0), 0) * 100) / 100;

export default function LinesEditor({ title, tone, lines, onChange }) {
  const set = (i, patch) => onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <div className="card" style={{ marginBottom: 0 }}>
      <h2 style={{ color: tone }}>{title}</h2>
      <table className="lines">
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td style={{ width: '62%' }}><HeadInput value={l.name} onChange={(v) => set(i, { name: v })} /></td>
              <td><input type="number" min="0" step="0.01" placeholder="Amount" value={l.amount} onChange={(e) => set(i, { amount: e.target.value })} /></td>
              <td style={{ width: 40 }}>{lines.length > 1 && <button type="button" className="btn red sm" onClick={() => onChange(lines.filter((_, k) => k !== i))} aria-label="Remove line">✕</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ justifyContent: 'space-between', margin: '8px 0 0' }}>
        <button type="button" className="btn alt sm" onClick={() => onChange([...lines, { name: '', amount: '' }])}>+ Add line</button>
        <b>Total: {money(sumLines(lines))}</b>
      </div>
    </div>
  );
}
