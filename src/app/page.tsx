import { currentUser, demoSignupEnabled } from '@/lib/auth';
import { getAccountBalance, getAccountForBusiness, getTransactionHistory } from '@/lib/ledger';
import Dashboard from './dashboard';
import Link from 'next/link';
import { getCard } from '@/lib/cards';
import { query } from '@/lib/db';
import { Suspense } from 'react';
import { getExternalBankAccounts } from '@/lib/external-bank-accounts';
import { getPaymentHistory } from '@/lib/payments';
export const instant = false;

export default function Home() {
  return <Suspense fallback={<main className="shell"><p>Loading account…</p></main>}><HomeContent /></Suspense>;
}

async function HomeContent() {
  const user = await currentUser();
  if (!user) return <Dashboard user={null} account={null} balance={null} transactions={[]} card={null} holds={[]} sandbox={false} plaidSandbox={false} signupEnabled={demoSignupEnabled()} externalAccounts={[]} payments={[]} />;
  if (user.role === 'OPERATIONS') return <main className="shell"><h1>Operations</h1><p>Signed in as {user.name}.</p><Link href="/operations">Open operations review →</Link><form action="/api/auth/logout" method="post"><button>Sign out</button></form></main>;
  const account = user.business_id ? await getAccountForBusiness(user.business_id) : null;
  const balance = account ? await getAccountBalance(account.id) : null;
  const transactions = account ? await getTransactionHistory(account.id) : [];
  const card = account ? await getCard(account.id) : null;
  const holds = account ? (await query<{ stripe_authorization_id: string; authorized_amount_cents: string; remaining_hold_cents: string; status: string }>('SELECT stripe_authorization_id,authorized_amount_cents,remaining_hold_cents,status FROM authorization_holds WHERE account_id=$1 ORDER BY created_at DESC LIMIT 20', [account.id])).rows : [];
  const externalAccounts = account ? await getExternalBankAccounts(account.id) : [];
  const payments = account ? await getPaymentHistory(account.id) : [];
  return <Dashboard user={user} account={account} balance={balance} transactions={transactions} card={card} holds={holds} sandbox={process.env.STRIPE_SANDBOX_ENABLED === 'true'} plaidSandbox={process.env.PLAID_SANDBOX_ENABLED === 'true' && process.env.PLAID_ENV === 'sandbox'} signupEnabled={demoSignupEnabled()} externalAccounts={externalAccounts} payments={payments} />;
}
