'use client';

import { useState } from 'react';
import type { Account, Balance, BankTransaction } from '@/lib/ledger';
import type { User } from '@/lib/auth';
import type { CardRecord } from '@/lib/cards';
import type { ExternalBankAccount } from '@/lib/external-bank-accounts';
import type { Payment } from '@/lib/payments';
import ExternalBankAccounts from './external-bank-accounts';
import SendPayment from './send-payment';

type HoldView = { stripe_authorization_id: string; remaining_hold_cents: string; status: string };
type Props = { user: User; account: Account; balance: Balance | null; transactions: BankTransaction[]; card: CardRecord | null; holds: HoldView[]; sandbox: boolean; plaidSandbox: boolean; externalAccounts: ExternalBankAccount[]; payments: Payment[] };
const money = (cents: string | number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(cents) / 100);

function settledSpending(transactions: BankTransaction[]) {
  const months = new Map<string, { label: string; cents: number }>();
  for (const transaction of transactions) {
    if (transaction.status !== 'COMPLETED' || !['CARD_PURCHASE', 'OUTBOUND_PAYMENT'].includes(transaction.type)) continue;
    const date = new Date(transaction.settled_at ?? transaction.created_at);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const item = months.get(key) ?? { label: date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }), cents: 0 };
    item.cents += Number(transaction.amount_cents);
    months.set(key, item);
  }
  return [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-4).map(([, value]) => value);
}

export default function OwnerDashboard({ user, account, balance, transactions, card, holds, sandbox, plaidSandbox, externalAccounts, payments }: Props) {
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const activeHolds = holds.filter(hold => hold.status === 'ACTIVE');
  const spending = settledSpending(transactions);
  const maxSpending = Math.max(1, ...spending.map(month => month.cents));

  async function send(url: string, body?: object) {
    setBusy(true); setError('');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Request failed');
      if (url.includes('/sandbox/stripe/')) setTimeout(() => window.location.reload(), 1500);
      else window.location.reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Request failed'); setBusy(false); }
  }
  function addFunds(event: React.FormEvent) {
    event.preventDefault();
    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount)) { setError('Enter a positive dollar amount with at most two decimal places'); return; }
    const [whole, fraction = ''] = amount.split('.');
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(cents) || cents <= 0) { setError('Enter a positive dollar amount'); return; }
    send('/api/deposits', { amountCents: cents });
  }

  return <div className="owner-app">
    <nav className="owner-rail" aria-label="Dashboard sections">
      <a href="#overview" className="owner-mark" aria-label="Corgi Bank overview">✣</a>
      <a href="#overview" className="rail-link active" aria-label="Overview" title="Overview">⌂</a>
      <a href="#funding" className="rail-link" aria-label="Add funds" title="Add funds">↧</a>
      <a href="#payments" className="rail-link" aria-label="Payments" title="Payments">↗</a>
      <a href="#cards" className="rail-link" aria-label="Cards" title="Cards">▣</a>
      <a href="#activity" className="rail-link" aria-label="Activity" title="Activity">◷</a>
    </nav>
    <main className="owner-canvas" id="overview">
      <header className="owner-header"><div><span className="owner-kicker">CORGI BANK <span>·</span> BUSINESS CHECKING</span><h1>Hi, {user.name}</h1><p>Your money at a glance.</p></div><div className="owner-header-actions"><span className="sandbox-pill">Sandbox</span><button className="owner-signout" onClick={() => send('/api/auth/logout')} disabled={busy}>Sign out</button></div></header>
      <div className="owner-top-grid"><div className="owner-primary">
        <section className="owner-balance-hero" aria-labelledby="available-heading"><span id="available-heading">Available to spend</span><strong>{money(balance?.available_balance_cents ?? 0)}</strong><p>Recorded balance {money(balance?.recorded_balance_cents ?? 0)}</p></section>
        <div className="owner-overview-grid"><section className="owner-card-panel" id="cards"><div className="virtual-card" aria-label={card ? `Virtual card ending in ${card.last_four ?? 'unknown'}` : 'Virtual card not created'}><div className="virtual-card-top"><span>✣</span><span aria-hidden="true">◖)))</span></div><div className="virtual-card-bottom"><span>BUSINESS CHECKING<small>VIRTUAL CARD</small></span><strong>{card?.last_four ? `•••• ${card.last_four}` : '•••• ••••'}</strong></div></div><div className="owner-card-caption"><div><h2>{card ? 'Your virtual card' : 'Virtual card'}</h2><p>{card ? `${card.brand ?? 'Card'} · ${card.status}` : 'Ready when you are'}</p></div>{!card && <button disabled={busy || !sandbox} onClick={() => send('/api/cards')}>Create card</button>}</div></section>
          <section className="owner-insights" aria-label="Account totals"><div><span>Pending incoming</span><strong>{money(balance?.pending_inbound_cents ?? 0)}</strong><small>Awaiting deposit clearance</small></div><div><span>Pending outbound</span><strong>{money(balance?.pending_outbound_cents ?? 0)}</strong><small>Reserved for payments</small></div><div><span>Card holds</span><strong>{money(balance?.card_hold_cents ?? 0)}</strong><small>{activeHolds.length} active authorization{activeHolds.length === 1 ? '' : 's'}</small></div></section></div>
        <section className="owner-recent"><div className="owner-section-heading"><div><span className="owner-kicker">ACTIVITY</span><h2>Latest transactions</h2></div><a href="#activity">View all ↗</a></div>{transactions.length ? <div className="owner-recent-list">{transactions.slice(0, 5).map(transaction => <div className="owner-recent-row" key={transaction.id}><span className="transaction-glyph" aria-hidden="true">{['DEPOSIT', 'PAYMENT_RETURN', 'CARD_REFUND'].includes(transaction.type) ? '↙' : '↗'}</span><div className="owner-recent-name"><strong>{transaction.description ?? transaction.type.replaceAll('_', ' ')}</strong><small>{transaction.type.replaceAll('_', ' ')} · {new Date(transaction.created_at).toLocaleDateString()}</small></div><span className={`badge ${transaction.status.toLowerCase()}`}>{transaction.status}</span><strong className="owner-recent-amount">{['DEPOSIT', 'PAYMENT_RETURN', 'CARD_REFUND'].includes(transaction.type) ? '+' : '−'}{money(transaction.amount_cents)}</strong></div>)}</div> : <p>No transactions yet. Add funds to get started.</p>}</section>
      </div><aside className="owner-side" aria-label="Profile and spending"><section className="owner-profile"><div className="owner-avatar" aria-hidden="true">{user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')}</div><h2>{user.name}</h2><p>{user.email}</p><div className="owner-profile-detail"><span>Account status</span><strong>{account.status}</strong></div><div className="owner-profile-detail"><span>Currency</span><strong>{account.currency}</strong></div><div className="owner-profile-detail"><span>Account ID</span><strong className="owner-account-id">{account.id}</strong></div></section><section className="owner-spending"><span className="owner-kicker">OUTGOING</span><h2>Settled spending</h2>{spending.length ? <div className="owner-spending-chart" aria-label="Settled outgoing by month">{spending.map(month => <div className="owner-spending-bar" key={month.label}><span title={`${month.label}: ${money(month.cents)}`} style={{ height: `${Math.max(10, Math.round(month.cents / maxSpending * 100))}%` }} /><strong>{month.label}</strong><small>{money(month.cents)}</small></div>)}</div> : <p>No settled card purchases or outbound payments yet.</p>}<p className="owner-chart-note">Completed purchases and payments from your transaction history.</p></section></aside></div>
      <div className="owner-actions-grid"><section className="panel funding" id="funding"><div><span className="owner-kicker">MOVE MONEY</span><h2>Add funds</h2><p>Deposits are simulated and stay pending until an authorized reviewer clears them.</p></div><form onSubmit={addFunds}><label>Amount in USD<input inputMode="decimal" placeholder="500.00" value={amount} onChange={event => setAmount(event.target.value)} required /></label><button disabled={busy}>Add funds</button></form></section><section className="panel owner-account-summary"><span className="owner-kicker">ACCOUNT</span><h2>Business checking</h2><p>USD · {account.status}</p><div><span>Recorded balance</span><strong>{money(balance?.recorded_balance_cents ?? 0)}</strong></div><div><span>Available balance</span><strong>{money(balance?.available_balance_cents ?? 0)}</strong></div></section></div>
      <div className="owner-workflow-grid"><div id="payments"><SendPayment recipients={externalAccounts} payments={payments} availableCents={balance?.available_balance_cents ?? 0} pendingCents={balance?.pending_outbound_cents ?? 0} enabled={plaidSandbox} /></div><ExternalBankAccounts accounts={externalAccounts} enabled={plaidSandbox} /></div>
      <div className="owner-workflow-grid"><section className="panel"><span className="owner-kicker">CARDS</span><h2>Card activity</h2><p>Pending purchases: {activeHolds.length} · Settled purchases: {transactions.filter(transaction => transaction.type === 'CARD_PURCHASE' && transaction.status === 'COMPLETED').length} · Refunds: {transactions.filter(transaction => transaction.type === 'CARD_REFUND').length}</p>{activeHolds.map(hold => <p key={hold.stripe_authorization_id}>Authorization {hold.stripe_authorization_id}: {money(hold.remaining_hold_cents)} reserved</p>)}{sandbox && card && <div className="sandbox"><h3>Stripe sandbox testing</h3><p>These controls use Stripe test helpers. Balances update after signed webhooks are processed.</p><div className="actions"><button disabled={busy} onClick={() => send('/api/sandbox/stripe/authorize', { amountCents: 8000 })}>Authorize $80</button><button disabled={busy || !activeHolds.length} onClick={() => { const hold = activeHolds[0]; if (hold) send('/api/sandbox/stripe/capture', { authorizationId: hold.stripe_authorization_id, amountCents: 6500 }); }}>Settle $65</button><button disabled={busy || !transactions.some(transaction => transaction.type === 'CARD_PURCHASE' && transaction.status === 'COMPLETED')} onClick={() => { const purchase = transactions.find(transaction => transaction.type === 'CARD_PURCHASE' && transaction.status === 'COMPLETED'); if (purchase) send('/api/sandbox/stripe/refund', { purchaseId: purchase.id, amountCents: 6500 }); }}>Refund $65</button><button className="secondary" onClick={() => window.location.reload()}>Refresh</button></div></div>}</section><section className="panel" id="activity"><span className="owner-kicker">HISTORY</span><h2>Transaction history</h2>{transactions.length ? <div className="tablewrap"><table><thead><tr><th>Transaction</th><th>Created</th><th>Status</th><th className="right">Amount</th></tr></thead><tbody>{transactions.map(transaction => <tr key={transaction.id}><td>{transaction.description ?? transaction.type}<small>{transaction.external_id}</small></td><td>{new Date(transaction.created_at).toLocaleString()}</td><td><span className={`badge ${transaction.status.toLowerCase()}`}>{transaction.status}</span></td><td className="right">{money(transaction.amount_cents)}</td></tr>)}</tbody></table></div> : <p>No transactions yet.</p>}</section></div>
      {error && <p role="alert" className="error">{error}</p>}
    </main>
  </div>;
}
