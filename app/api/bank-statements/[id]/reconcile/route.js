import { api, json, body, ip } from '@/lib/http';
import { withDb } from '@/lib/db';
import { nowTs } from '@/lib/util';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

// POST { line_id, reconciled: true|false, voucher_id? }
export const POST = api(async (req, { params, user }) => {
  const d = await body(req);
  return withDb(async (run) => {
    await run(`UPDATE bank_statement_lines SET reconciled = $1, matched_voucher_id = $2, updated_at = $3 WHERE id = $4 AND bank_statement_id = $5`,
      [!!d.reconciled, d.reconciled ? d.voucher_id || null : null, nowTs(), d.line_id, params.id]);
    await logActivity(run, user, ip(req), d.reconciled ? 'reconcile' : 'unreconcile', 'bank_statement_lines', d.line_id, `Statement ${params.id} line ${d.line_id}`);
    return json({ ok: true });
  });
}, { need: 'update' });
