# Corgi Bank — Phase 3

Business checking account creation and simulated incoming deposits, backed by PostgreSQL double-entry bookkeeping.

## Setup

Requires Node 20+, an existing Neon database with `db/migrations/0001_initial_schema.sql` already applied, and `psql` for migrations. Do **not** rerun `0001` on an existing database.

```bash
npm ci
# Put DATABASE_URL in .env (server only; never prefix it with NEXT_PUBLIC_).
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0002_one_account_per_business.sql
```

Set `SESSION_SECRET` to a random value of at least 32 characters in `.env` and in the deployment environment. For example, generate one with `openssl rand -hex 32`. The app refuses to issue or verify sessions without it.

Provision one owner and one operations reviewer with separate passwords. This command creates the business and users; it does not open the bank account. Passwords must have at least 12 characters. Run it once with the desired names and credentials:

```bash
export DATABASE_URL='postgresql://...'
export BUSINESS_NAME='Example LLC'
export OWNER_EMAIL='owner@example.com'
export OWNER_PASSWORD='a unique password of 12+ characters'
export OPERATIONS_EMAIL='reviewer@example.com'
export OPERATIONS_PASSWORD='another unique password of 12+ characters'
node scripts/provision-users.mjs
```

Existing users are never overwritten by the provisioning script. Keep these credentials private. Owners are tied to their business in `users.business_id`. Operations users can read all accounts, transactions, and journals; only they can settle deposits by default. Do not enable `ENABLE_DEMO_SETTLEMENT=true` outside an explicitly controlled demo environment.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For production, set `DATABASE_URL` and `SESSION_SECRET` as server environment variables on Vercel.

## Manual workflow

1. Sign in with the owner credentials and click **Open account**. Recorded, available, and pending balances show `$0.00`.
2. Enter `500.00` under **Add funds**. The deposit is `PENDING`; pending incoming shows `$500.00` while recorded and available stay `$0.00`.
3. Sign out and sign in as the operations reviewer. Open `/operations`, inspect the deposit and its external transaction ID, then click **Settle**.
4. Inspect the journal: one `$500.00` debit to `CASH` and one `$500.00` credit to `CUSTOMER_DEPOSITS`, both tied to the deposit transaction.
5. Sign back in as the owner. Recorded and available show `$500.00`; pending incoming shows `$0.00`, and the transaction is `COMPLETED`.
6. Repeating `POST /api/deposits/<id>/settle` as operations returns the same completed transaction and does not change the balance.

## API

All routes require a signed HTTP-only session cookie. Use `POST /api/auth/login` with `{ "email": "...", "password": "..." }`, then `POST /api/auth/logout` to sign out.

| Method | Route | Role | Body or query |
|---|---|---|---|
| POST | `/api/accounts` | Owner | None; returns existing account on retry |
| GET | `/api/accounts` | Owner | None |
| GET | `/api/accounts/:id/balance` | Owner of account or operations | None |
| POST | `/api/deposits` | Owner | `{ "amountCents": 50000 }` |
| POST | `/api/deposits/:id/settle` | Operations (or demo owner when enabled) | None |
| GET | `/api/transactions` | Owner or operations | Optional `accountId` for owner; required for operations |
| GET | `/api/operations` | Operations | None; includes accounts, deposits, and journals |

The owner UI accepts dollars and converts them to integer cents before calling the API. The API itself accepts only positive safe integers in cents. Account access is checked on the server.

## Tests

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

`npm test` uses `TEST_DATABASE_URL` or `DATABASE_URL`, creates a randomly named temporary schema, applies migrations there, checks the deposit lifecycle and rollback, and drops that schema afterward. It uses a direct Neon connection because the pooler does not accept the per-connection `search_path` startup option. Do not point it at a database where your role cannot create schemas.

## Current limits

Deposits are simulated; no actual money moves. There are no cards, outbound payments, reconciliation, or self-service user registration in this phase. An administrator provisions the owner and reviewer accounts. Sessions expire after eight hours and are signed with `SESSION_SECRET`.
