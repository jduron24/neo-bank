# Engineering decisions

## 2026-12-06 — Pending deposits are excluded from available funds

A requested deposit is only an incoming promise. Until settlement, its transaction is `PENDING` and it creates no ledger entries. The existing `account_balances` view reports it as `pending_inbound_cents` but excludes it from both recorded and available balances. This prevents spending funds that have not cleared.

## 2026-12-06 — Balances come from posted ledger entries

Accounts have no mutable balance column. `getAccountBalance()` reads `account_balances`, which sums posted `CUSTOMER_DEPOSITS` entries and subtracts active holds and pending outbound reservations for availability. This leaves an auditable source for every balance change.

## 2026-12-06 — Financial postings are immutable

The existing database triggers reject updates and deletes of journals and ledger entries. Errors or reversals must be represented by new transactions and journals in a later phase; changing history would erase evidence and make balances difficult to reconstruct.

## 2026-12-06 — Deposit clearing is simulated

No external funding provider is integrated in this phase. An operations user can explicitly clear a pending deposit through the protected sandbox endpoint; an owner can do so only when `ENABLE_DEMO_SETTLEMENT=true` is set for a demo deployment. This action does not transfer real money.

## 2026-12-06 — Duplicate settlement prevention

Settlement locks the account and transaction in one PostgreSQL transaction, checks the current status, and posts with `simulated:deposit:<transaction-id>:settlement` as a unique deterministic key. Repeated requests return the completed transaction. The database's unique posting key also prevents a duplicate posting if another code path retries it.

## 2026-12-06 — One account per business

Migration `0002_one_account_per_business.sql` adds a unique index on `accounts.business_id`. The service returns the existing account on a repeated open request. The index closes the race between concurrent requests.
