# Lipila payment integration

lembavelle. collects payments through [Lipila](https://lipila.io) using mobile money (MTN, Airtel, Zamtel) and Visa/Mastercard. The code is in `src/server/payments/lipila.ts` (API client) and `src/server/payments/service.ts` (order and payment logic).

## Source and verification status

The integration follows the **official Lipila documentation** (docs.lipila.io, all 18 pages, compiled 3 December 2026 and provided by the project owner). It was first built from two community SDKs (`lipila_flutter`, `payrail`) and then checked line by line against the official docs. The two agree.

| Item | Implemented as (official docs) | Status |
| --- | --- | --- |
| Base URLs | sandbox `https://api.lipila.dev`, production `https://blz.lipila.io`. Dashboards at `dashboard.lipila.dev` / `dashboard.lipila.io` | ☑ docs + live check (production key accepted on `blz.lipila.io`) |
| Authentication | header `x-api-key: <Lsk… key>`. A key from the wrong environment → 401 | ☑ docs + live check |
| Callback URL | header `callbackUrl` on each collection request | ☑ docs |
| Mobile money | `POST /api/v1/collections/mobile-money` with `{ referenceId, amount, narration, accountNumber: "260XXXXXXXXX", currency, email?, referenceData? }` → `status: "Pending"` | ☑ docs |
| Card | `POST /api/v1/collections/card` with nested `customerInfo {firstName, lastName, phoneNumber, email, city, country: "ZM", address, zip}` and `collectionRequest {referenceId, amount, narration, accountNumber, currency, backUrl, referenceData}`. The response has `cardRedirectionUrl` | ☑ docs |
| Status check | `GET /api/v1/collections/check-status?referenceId=…`. 404 = reference not found | ☑ docs + live check |
| Status values | `Pending`, `Successful`, `Failed` | ☑ docs |
| Amounts | Decimals in major units. Responses may use 4 decimals (`3.0000`), which are parsed exactly | ☑ docs |
| Webhook body | Flat callback body `{referenceId, status, amount, currency, paymentType, externalId, …}` **or** the Standard Webhooks envelope `{type, data:{…}}`. Both are parsed | ☑ docs |
| Webhook signature | `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256(base64-decoded secret, "id.timestamp.rawBody")>`. Space-separated signatures during key rotation. 300-second tolerance | ☑ docs (matches the unit tests) |
| Errors | 400, 401, 403 (inactive key), 404, 429 (rate limit), 500. A POST that times out or gets 429/5xx is treated as **ambiguous** and reconciled, never assumed failed | ☑ docs |

**Still to prove with real transactions:** one successful and one failed collection end to end, including receiving a signed webhook at the production URL. See *Sandbox tests* below.

The official docs do **not** list sandbox test numbers. The community SDKs mention these; confirm them in your sandbox dashboard before relying on them:

| Number | Expected |
| --- | --- |
| `0977000001` | Successful |
| `0977000002` | Failed |
| `0977000003` | Stays pending |

## Payment flow

1. **Checkout** (`placeOrderAction`): prices are read from the database, never from the browser. An order is created (`LV-YYYYMMDD-XXXXXX`) and the cart is cleared.
2. **Initiate** (`initiatePayment`): a `payments` row is created with a unique `referenceId` (`<order>-<n>`), then Lipila is called.
   - Mobile money: the customer approves the payment on their phone.
   - Card: the customer is redirected to Lipila's hosted card page.
   - The initiation response is **never** treated as payment success.
3. **Confirmation**: three independent triggers all call `verifyPayment`:
   - the **webhook** (`/api/webhooks/lipila`)
   - the customer's **status page polling**
   - the **cron reconciler** (`/api/cron/reconcile`, which catches missed webhooks and closed tabs)
4. **`verifyPayment`** asks Lipila's status API, then checks that the reference, **amount** and **currency** match what we stored. Only then does it call `fulfilPayment`.
5. **`fulfilPayment`** runs in one database transaction with row locks and is idempotent:
   - marks the payment and order as paid
   - adds books to the buyer's library
   - writes the earnings ledger and platform commission rows (both have unique constraints per order item)
   - increments sales counts and decrements stock for physical copies
   - notifies the buyer and the authors

   Repeated webhooks or polls are therefore harmless.
6. **Duplicate payments** (the customer paid twice for the same order) are recorded and flagged to admins for a manual refund.

All requests and responses are written to `payment_events` and are visible under **Admin → Orders → (order)**.

### Webhook handling

- The **raw** body is verified (never re-serialised JSON).
- With `LIPILA_WEBHOOK_SECRET` set, invalid or stale signatures get a **401** and are logged.
- Events are de-duplicated by `webhook-id`.
- The webhook's own `status` field is **never trusted**. The payment is always re-verified with the status API.

### Status mapping

| Lipila | Payment | Order |
| --- | --- | --- |
| Successful (+ amount/currency match) | `successful` | `paid` → books granted |
| Pending | `pending` | `awaiting_payment` |
| Failed | `failed` | `failed` (customer can retry) |
| Network error / timeout on initiation | `unknown` | stays open. Reconciled by cron, never assumed failed or successful |
| Successful but amount mismatch | stays unverified, admin alerted | not paid |

> **Keys are environment-specific.** A production key (`lsk_…` from the live dashboard) is rejected by the sandbox with 401, and vice-versa. Set `LIPILA_ENVIRONMENT` to match the key.

## Setup

1. Create sandbox and production apps in the Lipila dashboard.
2. Set `LIPILA_ENVIRONMENT`, `LIPILA_API_KEY` and `LIPILA_WEBHOOK_SECRET` (see [ENVIRONMENT.md](ENVIRONMENT.md)).
3. Register the callback URL shown at **Admin → Settings** (`https://www.lembavelle.com/api/webhooks/lipila`) if the dashboard asks for one. The app also sends it on each request.
4. Make sure `CRON_SECRET` is set and the reconcile job runs (see [DEPLOYMENT.md](DEPLOYMENT.md)).
5. Enable only the methods your Lipila account supports at **Admin → Settings → Payment methods**.

## Sandbox tests

For each test, buy a book and confirm:
- the order status
- the library entry, which should appear only on success
- the author earnings row with the 80/20 split
- the webhook rows in Admin → Orders

## What Lipila is *not* used for

- **Refunds.** The documented API has no refund endpoint. Refund manually through the Lipila dashboard or mobile money, then mark the order in your records.
- **Author payouts.** Lipila has disbursement APIs (mobile money and bank), but they require an **activated merchant account and whitelisted server IPs**, which serverless hosts like Vercel don't have. This platform therefore does **not** use automatic payouts. Withdrawals are approved and paid **manually** by an admin, who records the payout reference (Admin → Withdrawals). Automating payouts later is a separate, deliberate project. It needs reconciliation and fraud controls.

## Operational notes from the docs

- **MTN prompts can be delayed.** The order page tells MTN customers to dial `*115#` if no prompt appears.
- **Settlement fees** (wallet → bank) are tiered, from K5 for up to K150 to K200 above K1.5M. Collection fees are a percentage per transaction. Factor both into the 20% commission.
- **Wallet balance** is available at `GET /api/v1/merchants/balance`. It is not used by the app.
