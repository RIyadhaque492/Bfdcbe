import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

neonConfig.webSocketConstructor = ws;

/**
 * One connection per API request (serverless friendly).
 *   await withDb(async (run, tx) => { const rows = await run('SELECT ... $1', [x]); ... })
 *   tx(cb) wraps cb in BEGIN/COMMIT (ROLLBACK on error).
 */
export async function withDb(fn) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  const run = async (text, params = []) => (await client.query(text, params)).rows;
  const tx = async (cb) => {
    await client.query('BEGIN');
    try {
      const out = await cb(run);
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    }
  };
  try {
    return await fn(run, tx);
  } finally {
    client.release();
    await pool.end();
  }
}
