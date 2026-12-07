import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { io } from 'next/cache';
import { query } from './db';
import { BankError } from './ledger';

export type User = { id: string; business_id: string | null; name: string; email: string; role: 'OWNER' | 'OPERATIONS'; password_hash?: string };
const cookieName = 'bank_session';
const lifetime = 60 * 60 * 8;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
  return value;
}
function signature(payload: string) { return createHmac('sha256', secret()).update(payload).digest('base64url'); }
export function hashPassword(password: string) {
  if (password.length < 12) throw new BankError('Password must have at least 12 characters');
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function verifyPassword(password: string, stored: string) {
  const [method, salt, hash] = stored.split(':');
  if (method !== 'scrypt' || !salt || !hash || !/^[0-9a-f]{128}$/.test(hash)) return false;
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
}
export async function login(email: string, password: string) {
  const user = (await query<User>('SELECT id,business_id,name,email,role,password_hash FROM users WHERE lower(email)=lower($1)', [email])).rows[0];
  if (!user?.password_hash || !verifyPassword(password, user.password_hash)) throw new BankError('Invalid email or password', 401);
  const expires = Math.floor(Date.now() / 1000) + lifetime;
  const payload = Buffer.from(JSON.stringify({ id: user.id, expires })).toString('base64url');
  (await cookies()).set(cookieName, `${payload}.${signature(payload)}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: lifetime });
  return { id: user.id, business_id: user.business_id, name: user.name, email: user.email, role: user.role };
}
export async function logout() { (await cookies()).delete(cookieName); }
export async function currentUser(): Promise<User | null> {
  // Session expiry and identity must be evaluated for the current request,
  // including during partial prefetches of pages that call this helper.
  await io();
  const value = (await cookies()).get(cookieName)?.value;
  if (!value) return null;
  const [payload, mac] = value.split('.');
  if (!payload || !mac) return null;
  const expected = signature(payload);
  if (mac.length !== expected.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!parsed.id || parsed.expires < Date.now() / 1000) return null;
    return (await query<User>('SELECT id,business_id,name,email,role FROM users WHERE id=$1', [parsed.id])).rows[0] ?? null;
  } catch { return null; }
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new BankError('Authentication required', 401);
  return user;
}
export function requireOwner(user: User) {
  if (user.role !== 'OWNER' || !user.business_id) throw new BankError('Owner access required', 403);
  return user.business_id;
}
export async function authorizeAccount(user: User, accountId: string) {
  if (user.role === 'OPERATIONS') return;
  const account = (await query<{ business_id: string }>('SELECT business_id FROM accounts WHERE id=$1', [accountId])).rows[0];
  if (!account || account.business_id !== user.business_id) throw new BankError('Account not found', 404);
}
export function requireSettlementAccess(user: User) {
  if (user.role !== 'OPERATIONS' && process.env.ENABLE_DEMO_SETTLEMENT !== 'true') throw new BankError('Operations access required', 403);
}
