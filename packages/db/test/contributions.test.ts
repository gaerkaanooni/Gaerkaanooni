import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { DomainError, defaultConfig } from '@pil/domain'
import { getTestDb, resetDb } from '@pil/testkit'
import { publishCampaign, screenCase, submitCampaign } from '../src/services/case-flows'
import {
  backCase,
  captureContribution,
  finalizeFundedCampaign,
  followCase,
  markExpired,
  markRefundFailed,
  refundContribution,
  refundExpiredCampaign,
} from '../src/services/contributions'
import { getPublicCampaign } from '../src/services/queries'
import { stubRefundGateway, type RefundGateway } from '../src/services/gateway'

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

async function liveCampaign(goalPaise = 500_000, deadlineAt = FUTURE) {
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
  if (deadlineAt.getTime() !== FUTURE.getTime()) {
    await db.case.update({ where: { id: c.id }, data: { deadlineAt } })
  }
  return db.case.findUniqueOrThrow({ where: { id: c.id } })
}

async function passDeadline(caseId: string) {
  await db.case.update({ where: { id: caseId }, data: { deadlineAt: PAST } })
}

async function fundRaisedSoFar(caseId: string): Promise<number> {
  const agg = await db.contribution.aggregate({
    where: { caseId, status: 'CAPTURED' },
    _sum: { netToCasePaise: true },
  })
  return agg._sum.netToCasePaise ?? 0
}

async function fundBalance(): Promise<number> {
  const agg = await db.ledgerEntry.aggregate({
    where: { type: { in: ['REPLENISHMENT', 'SURPLUS_SWEEP'] } },
    _sum: { amountPaise: true },
  })
  return agg._sum.amountPaise ?? 0
}

describe('followCase', () => {
  it('creates a follower backer with no contribution', async () => {
    const c = await liveCampaign()
    const backer = await followCase(db, { caseId: c.id, userId: 'user_9' })

    expect(backer.kind).toBe('FOLLOWER')
    expect(await db.contribution.count({ where: { caseId: c.id } })).toBe(0)
  })
})

describe('backCase', () => {
  it('creates a pending contribution with the correct fee split', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, {
      caseId: c.id,
      backerId: 'user_1',
      grossAmountPaise: 20_000,
      gatewayFeePaise: 400,
    })

    expect(contrib.status).toBe('PENDING')
    expect(contrib.netToCasePaise).toBe(19_000)
    expect(contrib.platformFeePaise).toBe(600)
    const backer = await db.backer.findFirst({ where: { caseId: c.id } })
    expect(backer?.kind).toBe('BACKER')
  })

  it('rejects an invalid amount', async () => {
    const c = await liveCampaign()
    await expect(
      backCase(db, { caseId: c.id, backerId: 'user_1', grossAmountPaise: 0, gatewayFeePaise: 0 }),
    ).rejects.toThrow(DomainError)
  })

  it('rejects backing a case that is not live', async () => {
    const c = await submitCampaign(db, {
      entryType: 'funded',
      title: 't',
      summary: 's',
      category: 'OTHER',
      goalAmountPaise: 100_000,
      track: 'CAMPAIGN',
      whatHappened: 'x',
    })
    await expect(
      backCase(db, { caseId: c.id, backerId: 'user_1', grossAmountPaise: 100, gatewayFeePaise: 0 }),
    ).rejects.toThrow(DomainError)
  })

  it('rejects backing a live funded case whose deadline has passed', async () => {
    const c = await liveCampaign()
    await passDeadline(c.id)
    const attempt = backCase(db, { caseId: c.id, backerId: 'user_1', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    await expect(attempt).rejects.toThrow(DomainError)
    await expect(attempt).rejects.toThrow('Funding for this matter has closed')
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('LIVE')
    expect(await db.contribution.count({ where: { caseId: c.id } })).toBe(0)
  })
})

describe('captureContribution', () => {
  it('captures a contribution, writes the ledger, and stays LIVE below goal', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 10_000, gatewayFeePaise: 200 })

    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 200 })

    const captured = await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })
    expect(captured.status).toBe('CAPTURED')
    expect(await fundRaisedSoFar(c.id)).toBe(9_500)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'CONTRIBUTION' } })).toBe(1)
    expect(await db.auditLog.count({ where: { action: 'contribution.captured' } })).toBe(1)
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('LIVE')
  })

  it('transitions to FUNDED at the exact goal boundary', async () => {
    const c = await liveCampaign(19_000)
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 20_000, gatewayFeePaise: 0 })

    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })

    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('FUNDED')
    expect(await db.auditLog.count({ where: { action: 'case.funded' } })).toBe(1)
  })

  it('routes a dispatched-track back to the response fund, with no threshold gate', async () => {
    const c = await submitCampaign(db, {
      entryType: 'dispatched',
      title: 'Illegal detention',
      summary: 'Urgent habeas.',
      category: 'CIVIL_LIBERTIES',
      goalAmountPaise: 100_000,
      track: 'RESPONSE',
      whatHappened: 'Detained.',
    })
    await db.case.update({
      where: { id: c.id },
      data: { stage: 'DISPATCHED', activeSinceAt: new Date(), publishedAt: new Date() },
    })

    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })

    expect(await fundBalance()).toBe(9_500)
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('DISPATCHED')
  })
})

describe('captureContribution idempotency', () => {
  it('writes one ledger row on a double capture', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    const first = await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0, razorpayPaymentId: 'pay_1' })
    const second = await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0, razorpayPaymentId: 'pay_1' })

    expect(first.alreadyCaptured).toBe(false)
    expect(second.alreadyCaptured).toBe(true)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'CONTRIBUTION' } })).toBe(1)
    expect(await db.auditLog.count({ where: { action: 'contribution.captured' } })).toBe(1)
  })

  it('produces exactly one ledger entry for concurrent captures', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    const results = await Promise.all([
      captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0, razorpayPaymentId: 'pay_c' }),
      captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0, razorpayPaymentId: 'pay_c' }),
    ])

    expect(results.filter((r) => !r.alreadyCaptured)).toHaveLength(1)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'CONTRIBUTION' } })).toBe(1)
  })

  it('clamps a gateway fee above the 5% total and records the reported fee', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 900 })

    const row = await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })
    expect(row.gatewayFeePaise).toBe(500)
    expect(row.platformFeePaise).toBe(0)
    const audit = await db.auditLog.findFirst({ where: { action: 'contribution.captured' } })
    expect((audit?.meta as { reportedGatewayFeePaise?: number }).reportedGatewayFeePaise).toBe(900)
  })
})

describe('markExpired', () => {
  it('expires a live campaign past deadline with the goal unmet', async () => {
    const c = await liveCampaign(500_000, PAST)
    const expired = await markExpired(db, { caseId: c.id, actorId: 'system' })
    expect(expired.stage).toBe('EXPIRED')
    expect(await db.auditLog.count({ where: { action: 'case.expired' } })).toBe(1)
  })

  it('refuses to expire a campaign that has already met its goal', async () => {
    const c = await liveCampaign(19_000)
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 20_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })
    await passDeadline(c.id)

    const after = await markExpired(db, { caseId: c.id, actorId: 'system' })
    expect(after.stage).toBe('FUNDED')
    expect(await db.auditLog.count({ where: { action: 'case.expired' } })).toBe(0)
  })

  it('returns the case unchanged when it has become FUNDED before the lock is taken', async () => {
    const c = await liveCampaign(500_000, PAST)
    await db.case.update({ where: { id: c.id }, data: { stage: 'FUNDED' } })
    const after = await markExpired(db, { caseId: c.id, actorId: 'system' })
    expect(after.stage).toBe('FUNDED')
  })
})

describe('refundContribution', () => {
  it('refunds the full gross amount back to the backer with a durable audit trail', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 20_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })

    await refundContribution(db, { contributionId: contrib.id, actorId: 'intern_1', reason: 'Campaign failed', gateway: stubRefundGateway })

    const refunded = await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })
    expect(refunded.status).toBe('REFUNDED')
    const refundLedger = await db.ledgerEntry.findFirst({ where: { caseId: c.id, type: 'REFUND' } })
    expect(refundLedger?.amountPaise).toBe(20_000)
    expect(await db.auditLog.count({ where: { action: 'refund.issued' } })).toBe(1)
  })

  it('flags refunds at the sign-off limit as requiring sign-off', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: defaultConfig.signoffLimitPaise, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })

    await refundContribution(db, { contributionId: contrib.id, actorId: 'intern_1', reason: 'Campaign failed', gateway: stubRefundGateway })

    const audit = await db.auditLog.findFirst({ where: { action: 'refund.issued' } })
    const meta = audit?.meta as { signoffRequired?: boolean }
    expect(meta.signoffRequired).toBe(true)
  })
})

describe('refundContribution gateway behaviour', () => {
  async function captured(fee = 0) {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 20_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: fee, razorpayPaymentId: `pay_${contrib.id}` })
    return { c, contrib }
  }

  it('calls the gateway with the payment id and gross amount', async () => {
    const { contrib } = await captured()
    const calls: Array<{ paymentId: string; amountPaise: number; contributionId: string }> = []
    const gateway: RefundGateway = {
      async refund(input) {
        calls.push(input)
        return { refundId: 'rfnd_1' }
      },
    }
    await refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway })

    expect(calls).toEqual([{ paymentId: `pay_${contrib.id}`, amountPaise: 20_000, contributionId: contrib.id }])
    const row = await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })
    expect(row.status).toBe('REFUNDED')
    expect(row.razorpayRefundId).toBe('rfnd_1')
    expect(row.refundedAt).not.toBeNull()
  })

  it('leaves REFUND_PENDING when the gateway fails and a retry succeeds', async () => {
    const { c, contrib } = await captured()
    let fail = true
    const gateway: RefundGateway = {
      async refund() {
        if (fail) throw new Error('gateway down')
        return { refundId: 'rfnd_2' }
      },
    }
    await expect(refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway })).rejects.toThrow('gateway down')
    expect((await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })).status).toBe('REFUND_PENDING')
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'REFUND' } })).toBe(0)
    const failed = await db.auditLog.findFirst({ where: { action: 'refund.failed' } })
    expect((failed?.meta as { error?: string }).error).toBe('gateway down')

    fail = false
    const res = await refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway })
    expect(res.alreadyRefunded).toBe(false)
    expect((await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })).status).toBe('REFUNDED')
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'REFUND' } })).toBe(1)

    const again = await refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway })
    expect(again.alreadyRefunded).toBe(true)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'REFUND' } })).toBe(1)
  })

  it('records the absorbed gateway fee when it is above zero', async () => {
    const { c, contrib } = await captured(300)
    await refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway: stubRefundGateway })

    const fee = await db.ledgerEntry.findFirst({ where: { caseId: c.id, type: 'FEE' } })
    expect(fee?.amountPaise).toBe(300)
    expect(fee?.category).toBe('gatewayFeeAbsorbed')
    const audit = await db.auditLog.findFirst({ where: { action: 'refund.issued' } })
    const meta = audit?.meta as { gatewayFeeReversed: boolean; gatewayFeeAbsorbedPaise: number }
    expect(meta.gatewayFeeReversed).toBe(false)
    expect(meta.gatewayFeeAbsorbedPaise).toBe(300)
  })

  it('writes no FEE entry when the gateway fee is zero', async () => {
    const { c, contrib } = await captured(0)
    await refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway: stubRefundGateway })
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'FEE' } })).toBe(0)
  })

  it('refuses a real gateway for a pledge with no payment on record', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })
    const real: RefundGateway = { async refund() { return { refundId: 'x' } } }

    await expect(refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway: real })).rejects.toThrow(
      'No gateway payment on record',
    )
    expect((await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })).status).toBe('REFUND_PENDING')
  })
})

describe('refundExpiredCampaign', () => {
  it('refunds every captured contribution and closes the campaign', async () => {
    const c = await liveCampaign(500_000)
    const a = await backCase(db, { caseId: c.id, backerId: 'u1', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    const b = await backCase(db, { caseId: c.id, backerId: 'u2', grossAmountPaise: 20_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: a.id, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: b.id, gatewayFeePaise: 0 })
    await passDeadline(c.id)
    await markExpired(db, { caseId: c.id, actorId: 'system' })

    const closed = await refundExpiredCampaign(db, { caseId: c.id, actorId: 'intern_1', gateway: stubRefundGateway })

    expect(closed.case.stage).toBe('CLOSED')
    expect(closed.refunded).toBe(2)
    expect(await db.contribution.count({ where: { caseId: c.id, status: 'REFUNDED' } })).toBe(2)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'REFUND' } })).toBe(2)
  })
})

describe('finalizeFundedCampaign', () => {
  it('sweeps 25% of the surplus to the response fund at the deadline', async () => {
    const c = await liveCampaign(100_000)
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 200_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })
    await passDeadline(c.id)

    await finalizeFundedCampaign(db, { caseId: c.id, actorId: 'intern_1' })

    // net 190,000 vs goal 100,000 => surplus 90,000; 25% = 22,500 swept
    const sweep = await db.ledgerEntry.findFirst({ where: { caseId: c.id, type: 'SURPLUS_SWEEP' } })
    expect(sweep?.amountPaise).toBe(22_500)
    expect(await fundBalance()).toBe(22_500)
    expect(await db.auditLog.count({ where: { action: 'surplus.swept' } })).toBe(1)
  })

  it('finalizes once and only once', async () => {
    const c = await liveCampaign(100_000)
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 200_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })
    await passDeadline(c.id)

    await finalizeFundedCampaign(db, { caseId: c.id, actorId: 'i' })
    await expect(finalizeFundedCampaign(db, { caseId: c.id, actorId: 'i' })).rejects.toThrow(DomainError)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'SURPLUS_SWEEP' } })).toBe(1)
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).finalizedAt).not.toBeNull()
  })

  it('refuses to finalize before the deadline or before funding', async () => {
    const future = await liveCampaign(100_000, FUTURE)
    const pending = await submitCampaign(db, {
      entryType: 'funded',
      title: 't',
      summary: 's',
      category: 'OTHER',
      goalAmountPaise: 100_000,
      track: 'CAMPAIGN',
      whatHappened: 'x',
    })

    await expect(finalizeFundedCampaign(db, { caseId: future.id, actorId: 'i' })).rejects.toThrow(DomainError)
    await expect(finalizeFundedCampaign(db, { caseId: pending.id, actorId: 'i' })).rejects.toThrow(DomainError)
  })
})

describe('late capture and refund races', () => {
  it.each(['EXPIRED', 'CLOSED'] as const)('captures a payment landing on a %s case without changing its stage', async (stage) => {
    const c = await liveCampaign(500_000)
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 600_000, gatewayFeePaise: 0 })
    await db.case.update({ where: { id: c.id }, data: { stage } })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })

    expect((await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })).status).toBe('CAPTURED')
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe(stage)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'CONTRIBUTION' } })).toBe(1)
    expect(await db.auditLog.count({ where: { action: 'contribution.captured-late', caseId: c.id } })).toBe(1)
    expect(await db.auditLog.count({ where: { action: 'case.funded' } })).toBe(0)
  })

  it('produces exactly one REFUND ledger row for two concurrent refunds', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 20_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 500 })
    const args = { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway: stubRefundGateway }
    await Promise.all([refundContribution(db, args), refundContribution(db, args)])
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'REFUND' } })).toBe(1)
    expect(await db.ledgerEntry.count({ where: { caseId: c.id, type: 'FEE' } })).toBe(1)
  })

  it('markRefundFailed puts a REFUNDED contribution back to REFUND_PENDING', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, { caseId: c.id, backerId: 'u', grossAmountPaise: 20_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0, razorpayPaymentId: 'pay_rf' })
    await refundContribution(db, { contributionId: contrib.id, actorId: 'a', reason: 'r', gateway: stubRefundGateway })

    const res = await markRefundFailed(db, { razorpayPaymentId: 'pay_rf', reason: 'Gateway reports the refund as failed' })
    expect(res.reverted).toBe(true)
    const row = await db.contribution.findUniqueOrThrow({ where: { id: contrib.id } })
    expect(row.status).toBe('REFUND_PENDING')
    expect(row.refundedAt).toBeNull()
    expect(row.razorpayRefundId).toBeNull()
    expect(await db.auditLog.count({ where: { action: 'refund.failed-at-gateway' } })).toBe(1)
    expect((await markRefundFailed(db, { razorpayPaymentId: 'pay_rf', reason: 'again' })).reverted).toBe(false)
  })
})

describe('public backer count', () => {
  it('ignores a backer who only opened a checkout', async () => {
    const c = await liveCampaign()
    await backCase(db, { caseId: c.id, backerId: 'pending_only', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    const paid = await backCase(db, { caseId: c.id, backerId: 'payer', grossAmountPaise: 10_000, gatewayFeePaise: 0 })
    await captureContribution(db, { contributionId: paid.id, gatewayFeePaise: 0 })

    const view = await getPublicCampaign(db, c.id)
    expect(view?.backerCount).toBe(1)
    expect(view?.supporterCount).toBe(2)
  })
})
