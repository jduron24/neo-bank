import { currentUser } from '@/lib/auth';
import { getAccountBalance, getAccountForBusiness, getTransactionHistory } from '@/lib/ledger';
import Dashboard from './dashboard';
import Link from 'next/link';
export const instant = false;

export default async function Home() {
  const user = await currentUser();
  if (!user) return <Dashboard user={null} account={null} balance={null} transactions={[]} />;
  if (user.role === 'OPERATIONS') return <main className="shell"><h1>Operations</h1><p>Signed in as {user.name}.</p><Link href="/operations">Open operations review →</Link><form action="/api/auth/logout" method="post"><button>Sign out</button></form></main>;
  const account = user.business_id ? await getAccountForBusiness(user.business_id) : null;
  const balance = account ? await getAccountBalance(account.id) : null;
  const transactions = account ? await getTransactionHistory(account.id) : [];
  return <Dashboard user={user} account={account} balance={balance} transactions={transactions} />;
}
