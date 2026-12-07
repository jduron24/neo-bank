import { currentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { query } from '@/lib/db';
import Operations from './review';
export const instant = false;
export default async function OperationsPage() {
  const user = await currentUser();
  if (!user || user.role !== 'OPERATIONS') redirect('/');
  const accounts = (await query(`SELECT a.id,b.name AS business_name,a.name,a.status,a.currency,a.created_at,ab.recorded_balance_cents,ab.pending_inbound_cents FROM accounts a JOIN businesses b ON b.id=a.business_id JOIN account_balances ab ON ab.account_id=a.id ORDER BY a.created_at DESC`)).rows;
  const transactions = (await query(`SELECT t.* FROM transactions t WHERE type='DEPOSIT' ORDER BY created_at DESC`)).rows;
  const entries = (await query(`SELECT j.id AS journal_id,j.transaction_id,j.posting_key,j.created_at,le.direction,le.amount_cents,la.code FROM journal_entries j JOIN ledger_entries le ON le.journal_id=j.id JOIN ledger_accounts la ON la.id=le.ledger_account_id ORDER BY j.created_at DESC,le.direction`)).rows;
  return <Operations accounts={accounts} transactions={transactions} entries={entries} />;
}
