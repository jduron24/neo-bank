# Corgi Bank — Phases 3 and 4

Phase 4 adds Stripe Issuing sandbox virtual cards and card purchase processing.

Business checking account creation and simulated incoming deposits, backed by PostgreSQL double-entry bookkeeping.

## Setup

Requires Node 20+, an existing Neon database with `db/migrations/0001_initial_schema.sql` already applied, and `psql` for migrations. Do **not** rerun `0001` on an existing database.

```bash
npm ci
# Put DATABASE_URL in .env (server only; never prefix it with NEXT_PUBLIC_).
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0002_one_account_per_business.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0003_one_virtual_card_per_account.sql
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
| POST / GET | `/api/cards` | Owner | Create or view the one virtual card |
| POST | `/api/webhooks/stripe` | Stripe | Signed raw webhook body |
| POST | `/api/sandbox/stripe/authorize` | Owner, sandbox enabled | `{ "amountCents": 8000 }` |
| POST | `/api/sandbox/stripe/capture` | Owner, sandbox enabled | `{ "authorizationId": "iauth_...", "amountCents": 6500 }` |
| POST | `/api/sandbox/stripe/refund` | Owner, sandbox enabled | `{ "purchaseId": "internal-uuid", "amountCents": 6500 }` |
| POST | `/api/sandbox/stripe/reverse` | Owner, sandbox enabled | `{ "authorizationId": "iauth_..." }` |

The owner UI accepts dollars and converts them to integer cents before calling the API. The API itself accepts only positive safe integers in cents. Account access is checked on the server.

## Tests

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

`npm test` uses `TEST_DATABASE_URL` or `DATABASE_URL`, creates a randomly named temporary schema, applies migrations there, checks the deposit lifecycle and rollback, and drops that schema afterward. It uses a direct Neon connection because the pooler does not accept the per-connection `search_path` startup option. Do not point it at a database where your role cannot create schemas.

## Stripe Issuing sandbox setup

Set these **server-side** values in `.env` for local development and in Vercel for deployment:

```text
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_SANDBOX_ENABLED=true
STRIPE_FINANCIAL_ACCOUNT_ID=fa_test_...
```

If Stripe assigns a different signing secret to its synchronous authorization endpoint, set `STRIPE_AUTH_WEBHOOK_SECRET=whsec_...` as well. The endpoint verifies signatures against the regular secret and then this authorization secret.
Set `STRIPE_FINANCIAL_ACCOUNT_ID` to an **open v2 financial account from the same Stripe sandbox**. The card service verifies the account through Stripe before issuing a card. You can find the ID using Stripe's [v2 financial account list API](https://docs.stripe.com/issuing/for-your-business#retrieve-your-financial-account-id). The ID is separate from a Financial Connections `fca_...` bank-linking ID.

In the trial sandbox, card creation was verified with Stripe: one active virtual card ending in `0005` is attached to the v2 financial account and persisted once in Neon. Repeating card creation returned that same internal card. The v2 account was credited with $500 in test funds using Stripe's sandbox financial-address helper. Separately, a $500 simulated deposit was cleared in Neon. Signed webhooks delivered by the Stripe CLI completed the $80 authorization, $65 capture, and $65 refund acceptance scenario. Local CLI forwarding and its signing secret are temporary; configure deployed webhook endpoints and secrets separately.

Never use an `sk_live_` key. The app rejects live-mode events and Stripe objects. In the Stripe Dashboard, confirm Issuing is enabled and fund the separate **test Issuing balance**. For deployed use, configure the real-time authorization endpoint for `issuing_authorization.request`, and a regular webhook for `issuing_authorization.created`, `issuing_authorization.updated`, `issuing_transaction.created`, and `issuing_card.updated`. Both endpoints can point to `/api/webhooks/stripe`, using their respective signing secrets. For local delivery, run `stripe listen --events issuing_authorization.request,issuing_authorization.created,issuing_authorization.updated,issuing_transaction.created,issuing_card.updated --forward-to localhost:3000/api/webhooks/stripe` in another terminal. Put its printed `whsec_` value in `.env` as `STRIPE_WEBHOOK_SECRET`, then restart the Next.js server so it reads the new value. Configure the Stripe authorization timeout behavior to decline if the app is unavailable.

Neon account funds do not automatically fund Stripe's test Issuing balance. If Stripe lacks test Issuing funds, it can decline before sending an authorization request. Use Stripe's sandbox funding controls to ensure at least $80 is available there. Test-helper settlement is accelerated; the scenario does not wait two days for merchant clearing.

### Card acceptance scenario

1. Sign in as an owner, open an account, initiate a $500 deposit, and have operations settle it as described above. Confirm recorded and available balances are `$500.00`.
2. On the owner dashboard, click **Create virtual card**. Only last four digits, brand, and status are shown; full card credentials are never stored in Neon or sent to the dashboard.
3. In **Stripe sandbox testing**, click **Authorize $80**. Once the signed request webhook is processed, refresh: recorded `$500.00`, available `$420.00`, active hold `$80.00`.
4. Click **Settle $65**. After the `issuing_transaction.created` capture webhook processes, refresh: recorded and available `$435.00`, active hold `$0.00`. The journal debits `CUSTOMER_DEPOSITS` and credits `CASH` by 6500 cents.
5. Click **Refund $65**. After the refund webhook processes, refresh: recorded and available `$500.00`. The refund has its own transaction and journal linked to the original purchase.
6. Inspect `/operations` to trace the Stripe event IDs, delivery counts, authorizations, internal transactions, posting keys, and ledger entries. A duplicate Stripe delivery increments its delivery count but creates no second posting.

The sandbox controls are owner-only and run actual Stripe test-helper APIs. Their HTTP responses initiate Stripe activity; only verified webhook deliveries change internal financial records. If an event fails, `/operations` shows the error. Stripe retries non-2xx asynchronous webhook responses, and the event remains retryable.

## Current limits

Deposits are simulated; no actual money moves through Neon. There are no physical cards, outbound payments, disputes, reconciliation, or self-service user registration. An administrator provisions the owner and reviewer accounts. Sessions expire after eight hours and are signed with `SESSION_SECRET`. Refunds with multiple possible original captures are flagged for investigation, not posted automatically.
