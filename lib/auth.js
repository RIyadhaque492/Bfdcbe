import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';

export const COOKIE = 'bfdc_token';
const secret = () => new TextEncoder().encode(process.env.JWT_SECRET || 'dev-only-secret-change-me');

export async function signToken(user) {
  return new SignJWT({ id: user.id, name: user.name, email: user.email, type: user.type })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(secret());
}

export async function currentUser() {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload;
  } catch {
    return null;
  }
}

// Laravel stores bcrypt hashes as $2y$; bcryptjs understands $2a$/$2b$ so normalise.
export function checkPassword(plain, hash) {
  if (!hash) return false;
  return bcrypt.compareSync(plain, hash.replace(/^\$2y\$/, '$2a$'));
}
export function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}

// Roles (same rules as the Laravel app): super_admin = everything, admin = create+update, employee = create only.
export const canDelete = (u) => u?.type === 'super_admin';
export const canUpdate = (u) => u?.type === 'super_admin' || u?.type === 'admin';
export const canCreate = () => true;
