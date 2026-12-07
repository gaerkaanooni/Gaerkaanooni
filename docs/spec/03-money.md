# 03 — Money & Fees

All money is integer paise, never floats. See `packages/domain/src/money.ts`.

## 1. Amounts

- `toPaise(rupees)` converts rupees to paise; `assertIntegerPaise` rejects non-integer values.
- `isBackAmountValid(amountPaise)` requires a positive integer of paise.
- Platform config (`packages/domain/src/config.ts`): `platformFeePercent: 5`, `signoffLimitPaise: 25_000 * 100`.

## 2. Contribution split

Given a gross amount in paise and the gateway's fee in paise:

```
totalFeePaise   = floor(grossPaise × platformFeePercent / 100)
platformFeePaise = totalFeePaise − gatewayFeePaise
netToCasePaise  = grossPaise − totalFeePaise
```

- The platform fee is inclusive of the gateway fee; whatever the gateway keeps, the platform keeps
  the remainder. The case is never charged on top of the 5% headline.
- `netToCasePaise` is what counts toward the campaign goal.

## 3. Threshold

`isThresholdMet(capturedNet, goalPaise)` — a `LIVE` case flips to `FUNDED` the moment cumulative
*captured net* reaches the goal. The transition is evaluated on every captured contribution
(`captureContribution`).

## 4. Charge now, refund on miss

- A pledge is charged immediately. If the campaign misses its goal by the deadline, every captured
  pledge is refunded at **100% of gross**.
- Razorpay does not return its fee on refund, so the platform absorbs it. A refund writes a `REFUND`
  ledger entry for gross and, when the recorded gateway fee is above zero, a `FEE` entry with
  category `gatewayFeeAbsorbed`. Audit `meta` carries `gatewayFeeReversed: false`,
  `gatewayFeeAbsorbedPaise`, and `refundId`.
- Refund states: `CAPTURED` -> `REFUND_PENDING` (claimed; gateway call in flight or failed, retryable)
  -> `REFUNDED`. A gateway failure writes audit `refund.failed` and leaves `REFUND_PENDING`.
- `requiresSignOff(amountPaise, signoffLimitPaise)` is true for amounts >= the limit (Rs 25,000).
  Those refunds are flagged `meta.signoffRequired: true` for a second pair of eyes.
- Capture is atomic and idempotent: one transaction claims `PENDING` -> `CAPTURED`, writes the
  ledger and audit rows, and checks the goal. A second or concurrent capture returns
  `alreadyCaptured` and writes nothing. A reported gateway fee above the 5% total is clamped to the
  total; the reported value is kept in the audit `meta`.
- Unpaid (`PENDING`) checkouts are not pledges and are hidden from the backer docket.

## 5. Surplus sweep

When a funded campaign is finalized (once; `Case.finalizedAt` blocks a repeat, allowed from `FUNDED` through `RESOLVED`), surplus = capturedNet − goal. `surplusToFundPercent: 25` of the
surplus is swept into the response fund as a `SURPLUS_SWEEP` ledger entry; the rest stays with the
case for disbursement.

## 6. Acceptance criteria

- Any back amount that is not a positive integer of paise is rejected with `DomainError`.
- The net credited to a case equals gross minus 5% platform fee, with the gateway fee carved out of
  that 5% (never added on top).
- A live campaign reaches `FUNDED` exactly when captured net ≥ goal.
- Refunds always return full gross, and the gateway fee is absorbed by the platform; sign-off is flagged at ₹25,000 and above.
- Overage on a funded campaign splits 25% to the response fund / 75% stays with the case.

## 7. Deadline settlement

`runDeadlineSettlement` covers funded-track cases past their deadline, each in its own try/catch:
`LIVE` below goal is expired then refunded; `EXPIRED` (earlier partial failure) is refunded again;
`FUNDED` or later with `finalizedAt` null and captured net >= goal is finalized. A case closes only
when no `CAPTURED` or `REFUND_PENDING` pledge remains. Runs daily from `/api/cron/settle` and on
demand from `POST /api/campaigns/[id]/settle` (ADMIN).
