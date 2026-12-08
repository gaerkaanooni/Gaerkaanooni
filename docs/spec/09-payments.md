# 09 — Payments (Razorpay) & Webhooks

Real payment capture in live mode, a deterministic stub in dev/test. See
`apps/web/src/lib/payments.ts` and the `back`, `back/confirm`, `razorpay/webhook`, `settle`, and
`cron/settle` routes.

## 1. Modes

`paymentsMode()` returns:

| Mode | Trigger | Behavior |
|---|---|---|
| `live` | `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` set | Real orders, Checkout.js, server-side payment verification, real refunds. |
| `stub` | no keys and (`NODE_ENV` is not `production` or `ALLOW_STUB_PAYMENTS=1`) | `back` returns `razorpayOrderId: null`; `back/confirm` captures directly; refunds use the stub gateway. The form shows "Sandbox mode". |
| `disabled` | no keys in production without `ALLOW_STUB_PAYMENTS` | `back` and `back/confirm` return 503; the form shows "Pledging opens soon"; cron skips. |

## 2. Flow

1. `POST /api/campaigns/[id]/back` — rate limited (10/min); `grossAmountPaise` must be an integer
   from Rs 100 to Rs 5,00,000 (400 otherwise). Creates a `PENDING` contribution; in live mode also a
   Razorpay order stored in `razorpayOrderId` (unique).
2. Client `BackForm` opens Checkout.js (live) or confirms directly (stub).
3. `POST /api/campaigns/[id]/back/confirm` — live: verify `HMAC-SHA256(orderId|paymentId)` with the
   key secret, fetch the payment from Razorpay and require `order_id` and `amount` to match the
   pledge, capture it if `authorized`, require `captured`, then `captureContribution` with the
   gateway `fee` (paise, GST included, null treated as 0) and the payment id. Always returns
   `{ ok: true, status: 'CAPTURED' }`, including on a repeat.
4. `POST /api/razorpay/webhook` — verifies `X-Razorpay-Signature` against `RAZORPAY_WEBHOOK_SECRET`
   (set when the webhook is created in the dashboard; not the key secret). 400 if the secret or
   signature is missing or invalid.
   - Dedupes on `x-razorpay-event-id` via a `WebhookEvent` row; a repeat returns
     `{ ok: true, duplicate: true }`. If processing fails the row is deleted so a retry runs.
   - `payment.captured`: finds the contribution by order id (unknown: 200, no retry loop); an amount
     differing from the pledge writes audit `payment.amount-mismatch` and returns 200; otherwise
     captures. Already-captured returns 200.
   - `refund.processed` / `refund.failed`: audit row only (`refund.gateway-processed` /
     `refund.gateway-failed`).

## 3. Refunds and settlement

`refundGateway()` is the Razorpay gateway in live mode, the stub in stub mode, and throws when
disabled. Razorpay refunds go to `POST /v1/payments/{id}/refund` with the gross amount. A pledge
without a stored payment id can only be refunded through the stub gateway. See `03-money.md`.

`GET /api/cron/settle` (Vercel Cron, daily 18:30 UTC = 00:00 IST, `vercel.json`) requires
`Authorization: Bearer $CRON_SECRET` and returns 401 if the secret is unset. It returns
`{ skipped: true }` when disabled. `POST /api/campaigns/[id]/settle` runs one case (ADMIN,
`case.refund`).

## 4. Signature verification

- `verifyPaymentSignature({ orderId, paymentId, signature, secret })` — checkout path, key secret.
- `verifyWebhookSignature({ body, signature, secret })` — webhook path, webhook secret.
- Both use constant-time comparison.

## 5. Acceptance criteria

- Stub mode: back then confirm yields a `CAPTURED` contribution with no keys configured.
- Production without keys and without `ALLOW_STUB_PAYMENTS` never accepts a pledge (503).
- Live: a tampered signature, wrong order, or wrong amount is rejected 400.
- Confirming twice, or confirm plus webhook, writes one ledger row.
- A replayed webhook event id is acknowledged and not reprocessed.
- A refund that fails at the gateway stays `REFUND_PENDING` and succeeds on retry.
