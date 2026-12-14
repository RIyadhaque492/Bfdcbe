// Creates all tables in Neon:  npm run db:migrate
import fs from 'node:fs';
import pg from 'pg';
try { process.loadEnvFile('.env.local'); } catch {}
const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set (put it in .env.local)'); process.exit(1); }
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
await client.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
console.log('Schema created / up to date.');
await client.end();
