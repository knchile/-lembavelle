# Lipila payment integration

lembavelle. collects payments through [Lipila](https://lipila.io) using mobile money (MTN, Airtel, Zamtel) and Visa/Mastercard. The code is in `src/server/payments/lipila.ts` (API client) and `src/server/payments/service.ts` (order and payment logic).

## ⚠️ Verify before going live

Lipila's official documentation (`docs.lipila.dev`) **could not be reached from the environment where this integration was built**. The endpoints, headers, payloads and webhook format below were taken from two independent, published client libraries, and they agree with each other:

- `lipila_flutter`, a Dart/Flutter SDK on pub.dev: <https://pub.dev/packages/lipila_flutter>
- `payrail`, a Rust payments crate with a Lipila adapter: <https://docs.rs/payrail>

Nothing was invented. Before launch, someone with access to your Lipila dashboard must:
1. Check every item in the table below against the official docs.
2. Run the sandbox tests at the end of this page.

Any differences are isolated to `lipila.ts`.

| Item | Implemented as | Verify |
| --- | --- | --- |
| Base URLs | sandbox `https://api.lipila.dev`, production `https://blz.lipila.io` | ☑ production confirmed (Dec 2026) |
| Authentication | header `x-api-key: <LIPILA_API_KEY>` | ☑ confirmed: a live `lsk_…` key is accepted on production; missing/invalid keys get 401 |
| Callback URL | header `callbackUrl: <APP_URL>/api/webhooks/lipila` on each collection request | ☐ |
| Mobile money | `POST /api/v1/collections/mobile-money`, body `{ referenceId, amount, narration, accountNumber: "260XXXXXXXXX", currency: "ZMW", email? }` | ☐ |
| Card | `POST /api/v1/collections/card`, body `{ customerInfo: {firstName, lastName, phoneNumber, email, city, country, address, zip}, collectionRequest: {referenceId, amount, narration, accountNumber, currency, backUrl} }`. Response contains `cardRedirectionUrl` | ☐ |
| Status check | `GET /api/v1/collections/check-status?referenceId=…` | ☑ authenticated request returns 404 for an unknown reference (route exists) |
| Status values | `Pending`, `Successful`, `Failed`. Anything else is treated as *unknown* and keeps polling | ☐ |
| Amounts | Major units (e.g. `150.00` = K150). Stored internally as integer ngwee | ☐ |
| Webhook signature | headers `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256(secret, "id.timestamp.rawBody")>`. Secret is base64, optionally prefixed `whsec_`. 5-minute replay window | ☐ |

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

The client libraries above document these sandbox mobile money numbers. Confirm them in the Lipila docs.

| Number | Expected |
| --- | --- |
| `0977000001` | Successful |
| `0977000002` | Failed |
| `0977000003` | Stays pending |

For each test, buy a book and confirm:
- the order status
- the library entry, which should appear only on success
- the author earnings row with the 80/20 split
- the webhook rows in Admin → Orders

## What Lipila is *not* used for

- **Refunds.** The API offers no refunds. Refund manually through the Lipila dashboard or mobile money, then mark the order in your records.
- **Author payouts.** Lipila has a disbursements API, but this platform does **not** assume or use automatic payouts. Withdrawals are approved and paid **manually** by an admin, who records the payout reference (Admin → Withdrawals). Automating payouts later is a separate, deliberate project. It needs reconciliation and fraud controls.
