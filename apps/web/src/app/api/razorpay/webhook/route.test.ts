// @vitest-environment node
import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { captureMock, refundFailedMock, prismaMock } = vi.hoisted(() => ({
  captureMock: vi.fn(),
  refundFailedMock: vi.fn(),
  prismaMock: {
    contribution: { findFirst: vi.fn(), findUnique: vi.fn() },
    auditLog: { create: vi.fn() },
    webhookEvent: { create: vi.fn(), delete: vi.fn() },
  },
}))

vi.mock('@pil/db', () => ({
  prisma: prismaMock,
  captureContribution: captureMock,
  markRefundFailed: refundFailedMock,
}))

import { POST } from './route'

const SECRET = 'whsec_test'
const sign = (body: string) => createHmac('sha256', SECRET).update(body, 'utf8').digest('hex')

const post = (event: unknown, signature?: string) => {
  const body = JSON.stringify(event)
  return POST(
    new Request('http://localhost/api/razorpay/webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': signature ?? sign(body) },
      body,
    }),
  )
}

const captured = (amount: number) => ({
  event: 'payment.captured',
  payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount, fee: 10 } } },
})

describe('POST /api/razorpay/webhook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.RAZORPAY_WEBHOOK_SECRET = SECRET
    prismaMock.contribution.findFirst.mockResolvedValue({ id: 'ct1', caseId: 'c1', grossAmountPaise: 50_000 })
  })

  it('rejects an invalid signature and captures nothing', async () => {
    const res = await post(captured(50_000), 'deadbeef')
    expect(res.status).toBe(400)
    expect(captureMock).not.toHaveBeenCalled()
    expect(prismaMock.contribution.findFirst).not.toHaveBeenCalled()
  })

  it('does not capture on an amount mismatch and records an audit entry', async () => {
    const res = await post(captured(49_999))
    expect(res.status).toBe(200)
    expect(captureMock).not.toHaveBeenCalled()
    expect(prismaMock.auditLog.create.mock.calls[0]![0].data.action).toBe('payment.amount-mismatch')
  })

  it('captures a matching payment', async () => {
    const res = await post(captured(50_000))
    expect(res.status).toBe(200)
    expect(captureMock).toHaveBeenCalledTimes(1)
  })

  it('audits an unmatched payment and still returns 200', async () => {
    prismaMock.contribution.findFirst.mockResolvedValue(null)
    const res = await post(captured(50_000))
    expect(res.status).toBe(200)
    expect(captureMock).not.toHaveBeenCalled()
    expect(prismaMock.auditLog.create.mock.calls[0]![0].data.action).toBe('payment.unmatched')
  })
})
