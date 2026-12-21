// Reset (or create) a login:   npm run user:set-password -- someone@example.com NewPassword123 [super_admin|admin|employee]
import bcrypt from 'bcryptjs';
import pg from 'pg';
try { process.loadEnvFile('.env.local'); } catch {}
const [email, password, type] = process.argv.slice(2);
if (!email || !password || password.length < 8) { console.error('Usage: npm run user:set-password -- <email> <password (min 8)> [role]'); process.exit(1); }
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();
const hash = bcrypt.hashSync(password, 10);
const ex = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [email.toLowerCase()]);
if (ex.rows.length) {
  await client.query('UPDATE users SET password = $1, type = COALESCE($2, type), updated_at = now() WHERE id = $3', [hash, type || null, ex.rows[0].id]);
  console.log(`Password updated for ${email}`);
} else {
  await client.query('INSERT INTO users (name, email, type, password, created_at, updated_at) VALUES ($1,$1,$2,$3,now(),now())', [email, type || 'super_admin', hash]);
  console.log(`User ${email} created as ${type || 'super_admin'}`);
}
await client.end();
