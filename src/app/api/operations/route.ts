import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { errorResponse } from '@/lib/http';
import { BankError } from '@/lib/ledger';
import { connection } from 'next/server';
export async function GET() {
  await connection();
  try {
    if ((await requireUser()).role !== 'OPERATIONS') throw new BankError('Operations access required', 403);
    const accounts = (await query(`SELECT a.id,a.business_id,b.name AS business_name,a.name,a.currency,a.status,a.created_at,ab.recorded_balance_cents,ab.available_balance_cents,ab.pending_inbound_cents FROM accounts a JOIN businesses b ON b.id=a.business_id JOIN account_balances ab ON ab.account_id=a.id ORDER BY a.created_at DESC`)).rows;
    const transactions = (await query(`SELECT t.*,a.business_id FROM transactions t JOIN accounts a ON a.id=t.account_id WHERE t.type='DEPOSIT' ORDER BY t.created_at DESC`)).rows;
    const journals = (await query(`SELECT j.id,j.account_id,j.transaction_id,j.posting_key,j.created_at,le.id AS entry_id,le.direction,le.amount_cents,la.code AS ledger_code FROM journal_entries j JOIN ledger_entries le ON le.journal_id=j.id JOIN ledger_accounts la ON la.id=le.ledger_account_id ORDER BY j.created_at DESC,le.direction`)).rows;
    return Response.json({ accounts, transactions, journals });
  } catch (error) { return errorResponse(error); }
}
