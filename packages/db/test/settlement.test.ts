import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { getTestDb, resetDb } from '@pil/testkit'
import { publishCampaign, screenCase, submitCampaign } from '../src/services/case-flows'
import { backCase, captureContribution, markRefundFailed } from '../src/services/contributions'
import { stubRefundGateway, type RefundGateway } from '../src/services/gateway'
import { runDeadlineSettlement } from '../src/services/settlement'

let db: PrismaClient

beforeAll(() => {
  db = getTestDb()
})

beforeEach(async () => {
  await resetDb(db)
})

afterAll(async () => {
  await db.$disconnect()
})

const FUTURE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
const PAST = new Date(Date.now() - 24 * 60 * 60 * 1000)

async function campaign(goalPaise: number, deadlineAt: Date) {
  const c = await submitCampaign(db, {
    entryType: 'funded',
    title: 'Yamuna pollution',
    summary: 'Untreated discharge.',
    category: 'ENVIRONMENT',
    region: 'Delhi',
    goalAmountPaise: goalPaise,
    deadlineAt: FUTURE,
    track: 'CAMPAIGN',
    whatHappened: 'Ongoing discharge.',
    applicantName: 'Asha Rao',
    contact: 'asha@example.com',
  })
  await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'Eligible.' })
  await publishCampaign(db, { caseId: c.id, actorId: 'intern_1' })
  await db.case.update({ where: { id: c.id }, data: { deadlineAt } })
  return c
}

async function passDeadline(caseId: string) {
  await db.case.update({ where: { id: caseId }, data: { deadlineAt: PAST } })
}

async function pledge(caseId: string, gross: number, paymentId: string) {
  const contrib = await backCase(db, { caseId, backerId: 'u', grossAmountPaise: gross, gatewayFeePaise: 0 })
  await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 100, razorpayPaymentId: paymentId })
  return contrib
}

describe('runDeadlineSettlement', () => {
  it('expires a missed campaign, refunds its pledges and closes it', async () => {
    const c = await campaign(500_000, FUTURE)
    await pledge(c.id, 10_000, 'pay_a')
    await pledge(c.id, 20_000, 'pay_b')
    await passDeadline(c.id)

    const summary = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })

    expect(summary.expired).toEqual([c.id])
    expect(summary.refundedContributions).toBe(2)
    expect(summary.refundFailures).toBe(0)
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('CLOSED')
    expect(await db.contribution.count({ where: { caseId: c.id, status: 'REFUNDED' } })).toBe(2)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'FEE' } })).toBe(2)
  })

  it('ignores campaigns whose deadline has not passed', async () => {
    const c = await campaign(500_000, FUTURE)
    await pledge(c.id, 10_000, 'pay_a')
    const summary = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })
    expect(summary.expired).toEqual([])
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('LIVE')
  })

  it('finalizes a met campaign once and only once', async () => {
    const c = await campaign(100_000, FUTURE)
    await pledge(c.id, 200_000, 'pay_a')
    await passDeadline(c.id)

    const first = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })
    const second = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })

    expect(first.finalized).toEqual([c.id])
    expect(second.finalized).toEqual([])
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'SURPLUS_SWEEP' } })).toBe(1)
    expect(first.expired).toEqual([])
  })

  it('reports partial refund failures and keeps the case open, then completes on retry', async () => {
    const c = await campaign(500_000, FUTURE)
    await pledge(c.id, 10_000, 'pay_ok')
    await pledge(c.id, 20_000, 'pay_bad')
    await passDeadline(c.id)
    const flaky: RefundGateway = {
      async refund(input) {
        if (input.paymentId === 'pay_bad') throw new Error('gateway down')
        return { refundId: `r_${input.paymentId}` }
      },
    }

    const first = await runDeadlineSettlement(db, { actorId: 'system', gateway: flaky })
    expect(first.expired).toEqual([c.id])
    expect(first.refundedContributions).toBe(1)
    expect(first.refundFailures).toBe(1)
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('EXPIRED')
    expect(await db.contribution.count({ where: { caseId: c.id, status: 'REFUND_PENDING' } })).toBe(1)

    const second = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })
    expect(second.expired).toEqual([])
    expect(second.refundFailures).toBe(0)
    expect(second.refundedContributions).toBe(1)
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('CLOSED')
  })

  it('processes only the requested case when caseId is given', async () => {
    const a = await campaign(500_000, PAST)
    const b = await campaign(500_000, PAST)
    const summary = await runDeadlineSettlement(db, { actorId: 'staff', gateway: stubRefundGateway, caseId: a.id })
    expect(summary.expired).toEqual([a.id])
    expect((await db.case.findUniqueOrThrow({ where: { id: b.id } })).stage).toBe('LIVE')
  })

  it('sweeps surplus for a funded case that advanced to ASSIGNED before the deadline', async () => {
    const c = await campaign(100_000, FUTURE)
    await pledge(c.id, 200_000, 'pay_a')
    await db.case.update({ where: { id: c.id }, data: { stage: 'ASSIGNED' } })
    await passDeadline(c.id)
    const summary = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })
    expect(summary.finalized).toEqual([c.id])
  })
})

describe('runDeadlineSettlement late sweep', () => {
  it.each(['EXPIRED', 'CLOSED'] as const)('refunds a payment that landed on a %s case', async (stage) => {
    const c = await campaign(500_000, FUTURE)
    const contrib = await pledge(c.id, 10_000, 'pay_late')
    await db.case.update({ where: { id: c.id }, data: { stage, deadlineAt: PAST } })

    const summary = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })
    // EXPIRED cases are refunded by the main pass; CLOSED ones by the late sweep.
    expect(summary.lateRefunds + summary.refundedContributions).toBe(1)
    expect((await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })).status).toBe('REFUNDED')
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'REFUND' } })).toBe(1)
  })

  it('retries a refund the gateway reported as failed', async () => {
    const c = await campaign(500_000, FUTURE)
    const contrib = await pledge(c.id, 10_000, 'pay_x')
    await db.case.update({ where: { id: c.id }, data: { deadlineAt: PAST } })
    await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })
    expect((await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })).status).toBe('REFUNDED')

    await markRefundFailed(db, { razorpayPaymentId: 'pay_x', reason: 'failed' })
    const summary = await runDeadlineSettlement(db, { actorId: 'system', gateway: stubRefundGateway })
    expect(summary.lateRefunds + summary.refundedContributions).toBe(1)
    expect((await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })).status).toBe('REFUNDED')
  })
})
