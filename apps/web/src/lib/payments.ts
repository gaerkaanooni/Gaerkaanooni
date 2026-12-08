import { createHmac, timingSafeEqual } from 'node:crypto'
import { stubRefundGateway, type RefundGateway } from '@pil/db'

export type PaymentsMode = 'live' | 'stub' | 'disabled'

/**
 * live: Razorpay keys set. stub: no keys outside production (or explicitly allowed). disabled: otherwise.
 * PAYMENTS_COMING_SOON=1 forces disabled whatever else is set, so the site can say
 * "pledging opens soon" while the gateway account is still being set up.
 */
export function paymentsMode(): PaymentsMode {
  if (process.env.PAYMENTS_COMING_SOON === '1') return 'disabled'
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) return 'live'
  if (process.env.NODE_ENV !== 'production' || process.env.ALLOW_STUB_PAYMENTS === '1') return 'stub'
  return 'disabled'
}

export function isPaymentsEnabled(): boolean {
  return paymentsMode() === 'live'
}

function authHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID!
  const keySecret = process.env.RAZORPAY_KEY_SECRET!
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`
}

function constantTimeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

export function verifyPaymentSignature(input: {
  orderId: string
  paymentId: string
  signature: string
  secret: string
}): boolean {
  const expected = createHmac('sha256', input.secret).update(`${input.orderId}|${input.paymentId}`).digest('hex')
  return constantTimeEqual(expected, input.signature)
}

export function verifyWebhookSignature(input: { body: string; signature: string; secret: string }): boolean {
  const expected = createHmac('sha256', input.secret).update(input.body, 'utf8').digest('hex')
  return constantTimeEqual(expected, input.signature)
}

export interface PaymentOrder {
  id: string
  amountPaise: number
  currency: string
}

export async function createPaymentOrder(input: { amountPaise: number; receipt: string }): Promise<PaymentOrder> {
  if (!isPaymentsEnabled()) {
    return { id: `order_stub_${Date.now().toString(36)}`, amountPaise: input.amountPaise, currency: 'INR' }
  }
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify({ amount: input.amountPaise, currency: 'INR', receipt: input.receipt }),
  })
  if (!res.ok) {
    throw new Error(`Razorpay order creation failed: ${res.status}`)
  }
  const body = (await res.json()) as { id: string; amount: number; currency: string }
  return { id: body.id, amountPaise: body.amount, currency: body.currency }
}

export interface GatewayPayment {
  id: string
  status: string
  amount: number
  order_id: string | null
  captured: boolean
  /** Gateway fee in paise, GST included. Can be null until the gateway settles it. */
  fee: number | null
  tax: number | null
}

export async function fetchPayment(paymentId: string): Promise<GatewayPayment> {
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authHeader() },
  })
  if (!res.ok) throw new Error(`Razorpay payment fetch failed: ${res.status}`)
  const b = (await res.json()) as Partial<GatewayPayment>
  return {
    id: b.id as string,
    status: b.status as string,
    amount: b.amount as number,
    order_id: b.order_id ?? null,
    captured: Boolean(b.captured),
    fee: b.fee ?? null,
    tax: b.tax ?? null,
  }
}

export async function capturePayment(paymentId: string, amountPaise: number): Promise<void> {
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR' }),
  })
  if (!res.ok) throw new Error(`Razorpay payment capture failed: ${res.status}`)
}

export const razorpayRefundGateway: RefundGateway = {
  async refund({ paymentId, amountPaise, contributionId }) {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
      body: JSON.stringify({ amount: amountPaise, notes: { contributionId } }),
    })
    if (!res.ok) throw new Error(`Razorpay refund failed: ${res.status}`)
    const body = (await res.json()) as { id: string }
    return { refundId: body.id }
  },
}

/**
 * Sandbox pledges never carry a gateway payment id. One that does was paid
 * through Razorpay for real, so the sandbox must never mark it refunded: that
 * would tell a backer their money came back when nothing moved.
 */
const guardedStubRefundGateway: RefundGateway = {
  sandbox: true,
  async refund(input) {
    if (input.paymentId) {
      throw new Error('This pledge was paid through the live gateway and cannot be refunded in sandbox mode')
    }
    return stubRefundGateway.refund(input)
  },
}

export function refundGateway(): RefundGateway {
  const mode = paymentsMode()
  if (mode === 'live') return razorpayRefundGateway
  if (mode === 'stub') return guardedStubRefundGateway
  throw new Error('Payments are disabled; cannot issue refunds')
}
