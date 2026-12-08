'use client';
import { useState } from 'react';
import type { Account, Balance, BankTransaction } from '@/lib/ledger';
import type { User } from '@/lib/auth';
import type { CardRecord } from '@/lib/cards';
import type { ExternalBankAccount } from '@/lib/external-bank-accounts';
import ExternalBankAccounts from './external-bank-accounts';
import SendPayment from './send-payment';
import type { Payment } from '@/lib/payments';

const money = (cents: string | number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(cents) / 100);
function parseDollars(value: string) {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value)) return null;
  const [dollars, fraction = ''] = value.split('.');
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}
type HoldView = { stripe_authorization_id: string; authorized_amount_cents: string; remaining_hold_cents: string; status: string };
export default function Dashboard({ user, account, balance, transactions, card, holds, sandbox, plaidSandbox, externalAccounts, payments }: { user: User | null; account: Account | null; balance: Balance | null; transactions: BankTransaction[]; card: CardRecord | null; holds: HoldView[]; sandbox: boolean; plaidSandbox: boolean; externalAccounts: ExternalBankAccount[]; payments: Payment[] }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [amount, setAmount] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function send(url: string, body?: object) {
    setBusy(true); setError('');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Request failed');
      if (url.includes('/sandbox/stripe/')) setTimeout(() => window.location.reload(), 1500);
      else window.location.reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Request failed'); setBusy(false); }
  }
  return <main className="shell">
    <header><div><span className="eyebrow">CORGI BANK · BUSINESS</span><h1>{user ? `Welcome, ${user.name}` : 'Business banking'}</h1></div>{user && <button className="secondary" onClick={() => send('/api/auth/logout')} disabled={busy}>Sign out</button>}</header>
    {!user ? <section className="panel login"><h2>Sign in</h2><p>Use the owner credentials provisioned by your administrator.</p><form onSubmit={e => { e.preventDefault(); send('/api/auth/login', { email, password }); }}><label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label><button disabled={busy}>Sign in</button></form></section> : !account ? <section className="panel"><h2>Open business checking</h2><p>Your USD checking account starts at $0.00.</p><button disabled={busy} onClick={() => send('/api/accounts')}>Open account</button></section> : <>
      <div className="balances"><section className="panel"><span>Available to spend</span><strong>{money(balance?.available_balance_cents ?? 0)}</strong></section><section className="panel"><span>Recorded balance</span><strong>{money(balance?.recorded_balance_cents ?? 0)}</strong></section><section className="panel"><span>Pending incoming</span><strong>{money(balance?.pending_inbound_cents ?? 0)}</strong></section><section className="panel"><span>Pending outbound</span><strong>{money(balance?.pending_outbound_cents ?? 0)}</strong></section></div>
      <section className="panel account"><div><h2>Business checking</h2><p>USD · {account.status} · Account {account.id}</p></div></section>
      <section className="panel funding"><div><h2>Add funds</h2><p>Simulated deposits remain pending until an authorized reviewer clears them.</p></div><form onSubmit={e => { e.preventDefault(); const cents = parseDollars(amount); if (!cents) { setError('Enter a positive dollar amount with at most two decimal places'); return; } send('/api/deposits', { amountCents: cents }); }}><label>Amount in USD<input inputMode="decimal" placeholder="500.00" value={amount} onChange={e => setAmount(e.target.value)} required /></label><button disabled={busy}>Add funds</button></form></section>
      <ExternalBankAccounts accounts={externalAccounts} enabled={plaidSandbox} />
      <SendPayment recipients={externalAccounts} payments={payments} availableCents={balance?.available_balance_cents ?? 0} pendingCents={balance?.pending_outbound_cents ?? 0} enabled={plaidSandbox} />
      <section className="panel"><h2>Virtual card</h2>{card ? <><p>{card.brand ?? 'Card'} ending in {card.last_four ?? '••••'} · {card.status}</p><p>Active authorization holds: {money(balance?.card_hold_cents ?? 0)}</p></> : <><p>Create one virtual USD card for this business account.</p><button disabled={busy || !sandbox} onClick={() => send('/api/cards')}>Create virtual card</button></>}
      {sandbox && card && <div className="sandbox"><h3>Stripe sandbox testing</h3><p>These controls use Stripe test helpers. Balances change only when signed Stripe webhooks are processed. Refresh if an event is still in flight.</p><div className="actions"><button disabled={busy} onClick={() => send('/api/sandbox/stripe/authorize', { amountCents: 8000 })}>Authorize $80</button><button disabled={busy || !holds.some(h => h.status === 'ACTIVE')} onClick={() => { const hold = holds.find(h => h.status === 'ACTIVE'); if (hold) send('/api/sandbox/stripe/capture', { authorizationId: hold.stripe_authorization_id, amountCents: 6500 }); }}>Settle $65</button><button disabled={busy || !transactions.some(t => t.type === 'CARD_PURCHASE' && t.status === 'COMPLETED')} onClick={() => { const purchase = transactions.find(t => t.type === 'CARD_PURCHASE' && t.status === 'COMPLETED'); if (purchase) send('/api/sandbox/stripe/refund', { purchaseId: purchase.id, amountCents: 6500 }); }}>Refund $65</button><button className="secondary" onClick={() => window.location.reload()}>Refresh</button></div></div>}</section>
      <section className="panel"><h2>Card activity</h2><p>Pending purchases: {holds.filter(h => h.status === 'ACTIVE').length} · Settled purchases: {transactions.filter(t => t.type === 'CARD_PURCHASE' && t.status === 'COMPLETED').length} · Refunds: {transactions.filter(t => t.type === 'CARD_REFUND').length}</p>{holds.filter(h => h.status === 'ACTIVE').map(h => <p key={h.stripe_authorization_id}>Authorization {h.stripe_authorization_id}: {money(h.remaining_hold_cents)} reserved</p>)}</section>
      <section className="panel"><h2>Transaction history</h2>{transactions.length ? <div className="tablewrap"><table><thead><tr><th>Transaction</th><th>Created</th><th>Status</th><th className="right">Amount</th></tr></thead><tbody>{transactions.map(t => <tr key={t.id}><td>{t.description ?? t.type}<small>{t.external_id}</small></td><td>{new Date(t.created_at).toLocaleString()}</td><td><span className={`badge ${t.status.toLowerCase()}`}>{t.status}</span></td><td className="right">{money(t.amount_cents)}</td></tr>)}</tbody></table></div> : <p>No transactions yet.</p>}</section>
    </>}{error && <p role="alert" className="error">{error}</p>}
  </main>;
}
