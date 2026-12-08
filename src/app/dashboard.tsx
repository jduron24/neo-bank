'use client';

import { useState } from 'react';
import type { Account, Balance, BankTransaction } from '@/lib/ledger';
import type { User } from '@/lib/auth';
import type { CardRecord } from '@/lib/cards';
import type { ExternalBankAccount } from '@/lib/external-bank-accounts';
import type { Payment } from '@/lib/payments';
import OwnerDashboard from './owner-dashboard';

type HoldView = { stripe_authorization_id: string; authorized_amount_cents: string; remaining_hold_cents: string; status: string };
type Props = { user: User | null; account: Account | null; balance: Balance | null; transactions: BankTransaction[]; card: CardRecord | null; holds: HoldView[]; sandbox: boolean; plaidSandbox: boolean; externalAccounts: ExternalBankAccount[]; payments: Payment[] };

export default function Dashboard({ user, account, balance, transactions, card, holds, sandbox, plaidSandbox, externalAccounts, payments }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(url: string, body?: object) {
    setBusy(true); setError('');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Request failed');
      window.location.reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Request failed'); setBusy(false); }
  }

  if (user && account) return <OwnerDashboard user={user} account={account} balance={balance} transactions={transactions} card={card} holds={holds} sandbox={sandbox} plaidSandbox={plaidSandbox} externalAccounts={externalAccounts} payments={payments} />;

  return <main className="shell"><header><div><span className="eyebrow">CORGI BANK · BUSINESS</span><h1>{user ? `Welcome, ${user.name}` : 'Business banking'}</h1></div>{user && <button className="secondary" onClick={() => send('/api/auth/logout')} disabled={busy}>Sign out</button>}</header>{!user ? <section className="panel login"><h2>Sign in</h2><p>Use the owner credentials provisioned by your administrator.</p><form onSubmit={event => { event.preventDefault(); send('/api/auth/login', { email, password }); }}><label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label><label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} required /></label><button disabled={busy}>Sign in</button></form></section> : <section className="panel"><h2>Open business checking</h2><p>Your USD checking account starts at $0.00.</p><button disabled={busy} onClick={() => send('/api/accounts')}>Open account</button></section>}{error && <p role="alert" className="error">{error}</p>}</main>;
}
