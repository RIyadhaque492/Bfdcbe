import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { HttpError, nowTs } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

// Creates a cheque book and one cheque leaf for every number in the range.
export const POST = api(async (req, { user }) => {
  const d = await body(req);
  const start = parseInt(d.start_number, 10), end = parseInt(d.end_number, 10);
  if (!d.bank_name || !d.account_no) throw new HttpError(422, 'Bank name and account number are required');
  if (!(start >= 0) || !(end >= start)) throw new HttpError(422, 'Invalid cheque number range');
  if (end - start >= 500) throw new HttpError(422, 'A book can hold at most 500 leaves');
  const width = String(d.end_number).length;
  return withDb(async (run, tx) => json(await tx(async (r) => {
    const ts = nowTs();
    const b = (await r(
      `INSERT INTO cheque_books (bank_name, account_no, book_no, start_number, end_number, current_number, status, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$4,'active',$6,$6) RETURNING id`,
      [d.bank_name, d.account_no, d.book_no || null, start, end, ts]
    ))[0];
    for (let i = start; i <= end; i++) await r(`INSERT INTO cheques (cheque_book_id, cheque_number, status, created_at, updated_at) VALUES ($1,$2,'new',$3,$3)`, [b.id, String(i).padStart(width, '0'), ts]);
    await logActivity(r, user, ip(req), 'create', 'cheque_books', b.id, `Cheque book ${d.bank_name} ${start}-${end}`);
    return { id: b.id, leaves: end - start + 1 };
  }), 201));
}, { need: 'update' });
