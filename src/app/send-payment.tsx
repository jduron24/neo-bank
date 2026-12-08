'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { ExternalBankAccount } from '@/lib/external-bank-accounts';
import type { Payment } from '@/lib/payments';
import AnimatedMoney from './animated-money';

const money = (cents: string | number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(cents) / 100);

export default function SendPayment({ recipients, payments, availableCents, pendingCents, enabled }: { recipients: ExternalBankAccount[]; payments: Payment[]; availableCents: string | number; pendingCents: string | number; enabled: boolean }) {
  const router = useRouter();
  const [recipientId, setRecipientId] = useState(recipients.find(r => r.status === 'ACTIVE')?.id ?? '');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestKey = useRef<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount)) { setError('Enter a valid dollar amount.'); return; }
    const [whole, fraction = ''] = amount.split('.');
    const amountCents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) { setError('Enter a positive amount.'); return; }
    if (amountCents > Number(availableCents)) { setError('Amount exceeds available funds.'); return; }
    if (!recipientId || !/^[\x20-\x7e]{1,15}$/.test(description.trim())) { setError('Choose a recipient and enter a description of 1–15 characters.'); return; }
    requestKey.current ??= crypto.randomUUID();
    setBusy(true);
    try {
      const response = await fetch('/api/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipientBankAccountId: recipientId, amountCents, description: description.trim(), idempotencyKey: requestKey.current }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'Payment request failed');
      requestKey.current = null;
      setAmount(''); setDescription('');
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Payment request failed. Retry with the same form.'); }
    finally { setBusy(false); }
  }

  return <section className="panel"><h2>Send payment</h2><p>Plaid Transfer sandbox · ACH credit. Available <AnimatedMoney cents={availableCents} /> · pending outbound <AnimatedMoney cents={pendingCents} />. Sending reserves funds immediately; settlement or return follows provider events.</p>
    <form className="payment-form" onSubmit={submit}><label>Recipient<select value={recipientId} onChange={event => { setRecipientId(event.target.value); requestKey.current = null; }} required><option value="">Select a linked bank account</option>{recipients.filter(r => r.status === 'ACTIVE').map(r => <option key={r.id} value={r.id}>{r.institution_name} · {r.account_name} {r.account_mask ? `•••• ${r.account_mask}` : ''}</option>)}</select></label><label>Amount (USD)<input inputMode="decimal" value={amount} onChange={event => { setAmount(event.target.value); requestKey.current = null; }} placeholder="100.00" required /></label><label>Description<input value={description} maxLength={15} onChange={event => { setDescription(event.target.value); requestKey.current = null; }} placeholder="Vendor payout" required /></label><button disabled={!enabled || busy || !recipientId}>Send payment</button></form>
    {error && <p role="alert" className="error">{error}</p>}
    <h3>Payment history</h3>{payments.length ? <div className="tablewrap"><table><thead><tr><th>Payment</th><th>Recipient</th><th>Amount</th><th>Internal / Plaid status</th><th>Created / settled</th></tr></thead><tbody>{payments.map(p => <tr key={p.id}><td className="mono">{p.id}<small>{p.description}</small></td><td>{p.institution_name} · {p.account_name} {p.account_mask ? `•••• ${p.account_mask}` : ''}</td><td>{money(p.amount_cents)}</td><td><span className={`badge ${p.status.toLowerCase()}`}>{p.status}</span><small>{p.provider_status}{p.failure_reason ? ` · ${p.failure_reason}` : ''}</small></td><td>{new Date(p.created_at).toLocaleString()}<small>{p.settled_at ? new Date(p.settled_at).toLocaleString() : 'Not settled'}</small></td></tr>)}</tbody></table></div> : <p>No outbound payments yet.</p>}
  </section>;
}
