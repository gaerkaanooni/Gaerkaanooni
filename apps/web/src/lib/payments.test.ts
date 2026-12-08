import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHmac } from 'node:crypto'
import { isPaymentsEnabled, paymentsMode, verifyPaymentSignature, verifyWebhookSignature } from './payments'

const SECRET = 'test-secret'

function hmac(input: string) {
  return createHmac('sha256', SECRET).update(input).digest('hex')
}

describe('verifyPaymentSignature', () => {
  it('accepts a valid payment signature', () => {
    const orderId = 'order_abc'
    const paymentId = 'pay_xyz'
    const signature = hmac(`${orderId}|${paymentId}`)
    expect(verifyPaymentSignature({ orderId, paymentId, signature, secret: SECRET })).toBe(true)
  })

  it('rejects a tampered signature', () => {
    const signature = hmac('order_abc|pay_xyz')
    expect(verifyPaymentSignature({ orderId: 'order_abc', paymentId: 'pay_OTHER', signature, secret: SECRET })).toBe(false)
    expect(verifyPaymentSignature({ orderId: 'order_abc', paymentId: 'pay_xyz', signature: 'deadbeef', secret: SECRET })).toBe(
      false,
    )
  })
})

describe('verifyWebhookSignature', () => {
  it('accepts a valid webhook body signature', () => {
    const body = '{"event":"payment.captured"}'
    const signature = hmac(body)
    expect(verifyWebhookSignature({ body, signature, secret: SECRET })).toBe(true)
  })

  it('rejects a body that was altered after signing', () => {
    const signature = hmac('{"event":"payment.captured"}')
    expect(verifyWebhookSignature({ body: '{"event":"payment.failed"}', signature, secret: SECRET })).toBe(false)
  })
})

describe('isPaymentsEnabled', () => {
  it('is disabled when no keys are configured', () => {
    const prevId = process.env.RAZORPAY_KEY_ID
    const prevSecret = process.env.RAZORPAY_KEY_SECRET
    delete process.env.RAZORPAY_KEY_ID
    delete process.env.RAZORPAY_KEY_SECRET
    expect(isPaymentsEnabled()).toBe(false)
    if (prevId) process.env.RAZORPAY_KEY_ID = prevId
    if (prevSecret) process.env.RAZORPAY_KEY_SECRET = prevSecret
  })
})

describe('paymentsMode', () => {
  const KEYS = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'ALLOW_STUB_PAYMENTS', 'NODE_ENV'] as const
  const saved: Record<string, string | undefined> = {}
  const env = process.env as Record<string, string | undefined>

  beforeEach(() => {
    for (const k of KEYS) {
      saved[k] = env[k]
      delete env[k]
    }
  })
  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete env[k]
      else env[k] = saved[k]
    }
  })

  it('is live when both keys are set, even in production', () => {
    env.RAZORPAY_KEY_ID = 'rzp_test_x'
    env.RAZORPAY_KEY_SECRET = 'secret'
    env.NODE_ENV = 'production'
    expect(paymentsMode()).toBe('live')
    expect(isPaymentsEnabled()).toBe(true)
  })

  it('is stub without keys outside production', () => {
    env.NODE_ENV = 'development'
    expect(paymentsMode()).toBe('stub')
    expect(isPaymentsEnabled()).toBe(false)
  })

  it('is disabled without keys in production', () => {
    env.NODE_ENV = 'production'
    expect(paymentsMode()).toBe('disabled')
  })

  it('is stub in production only when ALLOW_STUB_PAYMENTS is 1', () => {
    env.NODE_ENV = 'production'
    env.ALLOW_STUB_PAYMENTS = '1'
    expect(paymentsMode()).toBe('stub')
  })

  it('is disabled when PAYMENTS_COMING_SOON is 1, even with keys or in development', () => {
    env.PAYMENTS_COMING_SOON = '1'
    env.NODE_ENV = 'development'
    expect(paymentsMode()).toBe('disabled')
    env.RAZORPAY_KEY_ID = 'rzp_test_x'
    env.RAZORPAY_KEY_SECRET = 'y'
    expect(paymentsMode()).toBe('disabled')
  })

  it('needs both keys to go live', () => {
    env.NODE_ENV = 'production'
    env.RAZORPAY_KEY_ID = 'rzp_test_x'
    expect(paymentsMode()).toBe('disabled')
  })
})

describe('refundGateway in sandbox mode', () => {
  it('refuses a pledge that carries a live gateway payment id, and refunds one that does not', async () => {
    const { refundGateway } = await import('./payments')
    const saved = { ...process.env }
    delete process.env.RAZORPAY_KEY_ID
    delete process.env.RAZORPAY_KEY_SECRET
    delete process.env.PAYMENTS_COMING_SOON
    try {
      const gateway = refundGateway()
      await expect(gateway.refund({ paymentId: 'pay_Live123', amountPaise: 1000, contributionId: 'c1' })).rejects.toThrow(
        'cannot be refunded in sandbox mode',
      )
      await expect(gateway.refund({ paymentId: '', amountPaise: 1000, contributionId: 'c1' })).resolves.toEqual({
        refundId: 'rfnd_stub_c1',
      })
    } finally {
      process.env = saved
    }
  })
})
