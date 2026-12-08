'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Account, Balance, BankTransaction } from '@/lib/ledger';
import type { User } from '@/lib/auth';
import type { CardRecord } from '@/lib/cards';
import type { ExternalBankAccount } from '@/lib/external-bank-accounts';
import type { Payment } from '@/lib/payments';
import OwnerDashboard from './owner-dashboard';

type HoldView = { stripe_authorization_id: string; authorized_amount_cents: string; remaining_hold_cents: string; status: string };
type Props = { user: User | null; account: Account | null; balance: Balance | null; transactions: BankTransaction[]; card: CardRecord | null; holds: HoldView[]; sandbox: boolean; plaidSandbox: boolean; signupEnabled: boolean; externalAccounts: ExternalBankAccount[]; payments: Payment[] };

export default function Dashboard({ user, account, balance, transactions, card, holds, sandbox, plaidSandbox, signupEnabled, externalAccounts, payments }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(url: string, body?: object) {
    setBusy(true); setError('');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Request failed');
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Request failed'); setBusy(false); }
  }

  if (user && account) return <OwnerDashboard user={user} account={account} balance={balance} transactions={transactions} card={card} holds={holds} sandbox={sandbox} plaidSandbox={plaidSandbox} externalAccounts={externalAccounts} payments={payments} />;

  return <main className="shell"><header><div><span className="eyebrow">CORGI BANK · BUSINESS</span><h1>{user ? `Welcome, ${user.name}` : 'Business banking'}</h1></div>{user && <button className="secondary" onClick={() => send('/api/auth/logout')} disabled={busy}>Sign out</button>}</header>
    {!user ? <section className="panel auth-card"><div className="auth-switch"><button type="button" className={mode === 'signin' ? 'selected' : ''} onClick={() => { setMode('signin'); setError(''); }}>Sign in</button>{signupEnabled && <button type="button" className={mode === 'register' ? 'selected' : ''} onClick={() => { setMode('register'); setError(''); }}>Create a business login</button>}</div>
      {mode === 'signin' ? <><h2>Welcome back</h2><p>Sign in to manage your business account.</p><form onSubmit={event => { event.preventDefault(); send('/api/auth/login', { email, password }); }}><label>Email<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required /></label><button disabled={busy}>Sign in</button></form></> : <><h2>Create your business login</h2><p>Start a demo business profile. After signing in, choose whether to open a USD checking account.</p><form onSubmit={event => { event.preventDefault(); if (password !== confirmPassword) { setError('Passwords do not match'); return; } send('/api/auth/register', { businessName, ownerName, email, password }); }}><label>Business name<input value={businessName} onChange={event => setBusinessName(event.target.value)} maxLength={100} autoComplete="organization" required /></label><label>Your name<input value={ownerName} onChange={event => setOwnerName(event.target.value)} maxLength={100} autoComplete="name" required /></label><label>Work email<input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></label><label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /><small>At least 12 characters.</small></label><label>Confirm password<input type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" required /></label><button disabled={busy}>Create login</button></form></>}
    </section> : <section className="panel open-account-card"><span className="eyebrow">NEXT STEP</span><h2>Open business checking</h2><p>Your business profile is ready. Open one USD checking account when you’re ready; recorded and available balances will start at $0.00.</p><button disabled={busy} onClick={() => send('/api/accounts')}>Open account</button></section>}{error && <p role="alert" className="error">{error}</p>}
  </main>;
}
