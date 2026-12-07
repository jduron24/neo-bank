import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

async function main() {
const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)?.[1];
if (!url) throw new Error('Set TEST_DATABASE_URL or DATABASE_URL');
// Neon pooler rejects PostgreSQL startup options. Tests use a direct connection
// so every service query can be scoped to the disposable schema.
const directUrl = new URL(url);
directUrl.hostname = directUrl.hostname.replace('-pooler.', '.');
const schema = `test_${randomUUID().replaceAll('-', '')}`;
const admin = new pg.Client({ connectionString: directUrl.toString() });
await admin.connect();
try {
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.query(`SET search_path TO ${schema}`);
  await admin.query(readFileSync('db/migrations/0001_initial_schema.sql', 'utf8'));
  await admin.query(readFileSync('db/migrations/0002_one_account_per_business.sql', 'utf8'));
  process.env.DATABASE_URL = directUrl.toString();
  process.env.PGOPTIONS = `-c search_path=${schema}`;
  const { pool, query, transaction } = await import('../src/lib/db');
  const { createAccount, createDeposit, settleDeposit, getAccountBalance, postJournal, getTransactionHistory, validateCents } = await import('../src/lib/ledger');
  const { authorizeAccount } = await import('../src/lib/auth');
  try {
    const business = (await query<{ id: string }>("INSERT INTO businesses(name) VALUES('Test business') RETURNING id")).rows[0];
    const other = (await query<{ id: string }>("INSERT INTO businesses(name) VALUES('Other business') RETURNING id")).rows[0];
    const account = await createAccount(business.id);
    assert.equal(account.status, 'ACTIVE'); assert.equal(account.currency, 'USD');
    assert.equal((await createAccount(business.id)).id, account.id);
    const otherAccount = await createAccount(other.id);
    assert.notEqual(otherAccount.id, account.id);
    await assert.rejects(authorizeAccount({ id: randomUUID(), business_id: other.id, name: 'Other', email: 'other@example.com', role: 'OWNER' }, account.id));
    const zero = await getAccountBalance(account.id);
    assert.equal(Number(zero.recorded_balance_cents), 0); assert.equal(Number(zero.available_balance_cents), 0);
    const ledgerAccounts = await query<{ code: string }>('SELECT code FROM ledger_accounts WHERE account_id=$1', [account.id]);
    assert.equal(ledgerAccounts.rowCount, 3);
    assert.throws(() => validateCents(0)); assert.throws(() => validateCents(-1)); assert.throws(() => validateCents(1.5));
    const deposit = await createDeposit(account.id, 50000);
    assert.equal(deposit.status, 'PENDING'); assert.equal(deposit.provider, 'simulated');
    assert.equal((await getTransactionHistory(account.id)).length, 1);
    const pending = await getAccountBalance(account.id);
    assert.equal(Number(pending.pending_inbound_cents), 50000);
    assert.equal(Number(pending.recorded_balance_cents), 0); assert.equal(Number(pending.available_balance_cents), 0);
    const settled = await settleDeposit(deposit.id);
    assert.equal(settled.status, 'COMPLETED'); assert.ok(settled.settled_at);
    await settleDeposit(deposit.id);
    const final = await getAccountBalance(account.id);
    assert.equal(Number(final.recorded_balance_cents), 50000); assert.equal(Number(final.available_balance_cents), 50000); assert.equal(Number(final.pending_inbound_cents), 0);
    const entries = await query<{ direction: string; amount_cents: string }>('SELECT le.direction,le.amount_cents FROM ledger_entries le JOIN journal_entries j ON j.id=le.journal_id WHERE j.transaction_id=$1', [deposit.id]);
    assert.equal(entries.rowCount, 2);
    assert.equal(entries.rows.filter(e => e.direction === 'DEBIT').reduce((n,e) => n + Number(e.amount_cents),0), entries.rows.filter(e => e.direction === 'CREDIT').reduce((n,e) => n + Number(e.amount_cents),0));
    const journalCount = await query<{ count: string }>('SELECT count(*) FROM journal_entries WHERE transaction_id=$1', [deposit.id]);
    assert.equal(Number(journalCount.rows[0].count), 1);
    const failed = await createDeposit(account.id, 25000);
    await assert.rejects(transaction(async client => {
      await client.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [account.id]);
      await postJournal(client, account.id, failed.id, 'rollback-test', [
        { ledgerCode: 'CASH', direction: 'DEBIT', amountCents: 25000 },
        { ledgerCode: 'CUSTOMER_DEPOSITS', direction: 'CREDIT', amountCents: 25000 },
      ]);
      throw new Error('Simulated failure after posting');
    }));
    assert.equal(Number((await query<{ count: string }>('SELECT count(*) FROM journal_entries WHERE posting_key=$1', ['rollback-test'])).rows[0].count), 0);
    assert.equal((await query<{ status: string }>('SELECT status FROM transactions WHERE id=$1', [failed.id])).rows[0].status, 'PENDING');
    assert.equal(Number((await getAccountBalance(account.id)).recorded_balance_cents), 50000);
    console.log('Ledger workflow passed: zero, pending, settlement, duplicate, balanced posting, validation, rollback');
  } finally { await pool.end(); }
} finally {
  await admin.query('SET search_path TO public');
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin.end();
}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
