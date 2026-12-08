import type { PrismaClient } from '@prisma/client'
import type { RefundGateway } from './gateway'
import {
  computeContributionSplit,
  defaultConfig,
  DomainError,
  isBackAmountValid,
  isThresholdMet,
  requiresSignOff,
  transition,
} from '@pil/domain'
import { writeAudit } from './audit'
async function capturedNetFor(db: Pick<PrismaClient, 'contribution'>, caseId: string): Promise<number> {
  const agg = await db.contribution.aggregate({
    where: { caseId, status: 'CAPTURED' },
    _sum: { netToCasePaise: true },
  })
  return agg._sum.netToCasePaise ?? 0
}

export interface BackCaseInput {
  caseId: string
  backerId: string
  grossAmountPaise: number
  gatewayFeePaise: number
  razorpayOrderId?: string | null
}

export async function followCase(db: PrismaClient, input: { caseId: string; userId: string }) {
  const caseRec = await db.case.findUnique({ where: { id: input.caseId } })
  if (!caseRec) throw new DomainError('Case not found')
  if (caseRec.stage !== 'LIVE' && caseRec.stage !== 'FUNDED' && caseRec.stage !== 'DISPATCHED') {
    throw new DomainError('Only published cases accept support signals')
  }
  return db.backer.create({ data: { caseId: input.caseId, kind: 'FOLLOWER', userId: input.userId } })
}

export async function backCase(db: PrismaClient, input: BackCaseInput) {
  if (!isBackAmountValid(input.grossAmountPaise)) {
    throw new DomainError('Back amount must be a positive integer of paise')
  }
  const caseRec = await db.case.findUnique({ where: { id: input.caseId } })
  if (!caseRec) throw new DomainError('Case not found')
  if (caseRec.stage !== 'LIVE' && caseRec.stage !== 'FUNDED' && caseRec.stage !== 'DISPATCHED') {
    throw new DomainError('Only live campaigns accept contributions')
  }
  if (caseRec.entryType === 'FUNDED' && caseRec.deadlineAt && caseRec.deadlineAt.getTime() <= Date.now()) {
    throw new DomainError('Funding for this matter has closed')
  }

  const split = computeContributionSplit(input.grossAmountPaise, input.gatewayFeePaise, defaultConfig)
  return db.$transaction(async (tx) => {
    await tx.backer.create({ data: { caseId: input.caseId, kind: 'BACKER', userId: input.backerId } })
    return tx.contribution.create({
      data: {
        caseId: input.caseId,
        backerId: input.backerId,
        grossAmountPaise: split.grossAmountPaise,
        totalFeePaise: split.totalFeePaise,
        gatewayFeePaise: split.gatewayFeePaise,
        platformFeePaise: split.platformFeePaise,
        netToCasePaise: split.netToCasePaise,
        status: 'PENDING',
        razorpayOrderId: input.razorpayOrderId,
      },
    })
  })
}

export interface CaptureContributionInput {
  contributionId: string
  gatewayFeePaise: number
  razorpayPaymentId?: string | null
}

export async function captureContribution(
  db: PrismaClient,
  input: CaptureContributionInput,
): Promise<{ alreadyCaptured: boolean }> {
  const head = await db.contribution.findUnique({ where: { id: input.contributionId } })
  if (!head) throw new DomainError('Contribution not found')

  return db.$transaction(async (tx) => {
    // Serialise captures per case so the threshold check sees every committed capture.
    await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${head.caseId} FOR UPDATE`

    const contrib = await tx.contribution.findUniqueOrThrow({ where: { id: input.contributionId } })
    const totalFee = Math.floor((contrib.grossAmountPaise * defaultConfig.platformFeePercent) / 100)
    const gatewayFee = Math.min(input.gatewayFeePaise, totalFee)
    const split = computeContributionSplit(contrib.grossAmountPaise, gatewayFee, defaultConfig)

    const claimed = await tx.contribution.updateMany({
      where: { id: input.contributionId, status: 'PENDING' },
      data: {
        status: 'CAPTURED',
        capturedAt: new Date(),
        razorpayPaymentId: input.razorpayPaymentId ?? undefined,
        gatewayFeePaise: split.gatewayFeePaise,
        platformFeePaise: split.platformFeePaise,
        totalFeePaise: split.totalFeePaise,
        netToCasePaise: split.netToCasePaise,
      },
    })
    if (claimed.count === 0) {
      if (contrib.status === 'CAPTURED') return { alreadyCaptured: true }
      throw new DomainError(`Cannot capture a contribution in status ${contrib.status}`)
    }

    const caseRec = await tx.case.findUniqueOrThrow({ where: { id: contrib.caseId } })
    const dispatched = caseRec.entryType === 'DISPATCHED'

    if (dispatched) {
      await tx.ledgerEntry.create({
        data: {
          caseId: contrib.caseId,
          type: 'REPLENISHMENT',
          amountPaise: split.netToCasePaise,
          category: 'directDonation',
          note: 'Backer contribution routed to the response fund',
        },
      })
    } else {
      await tx.ledgerEntry.create({
        data: {
          caseId: contrib.caseId,
          type: 'CONTRIBUTION',
          amountPaise: split.netToCasePaise,
          category: null,
          note: 'Captured contribution net of platform fee',
        },
      })
    }

    await writeAudit(tx, {
      action: 'contribution.captured',
      actorId: contrib.backerId,
      caseId: contrib.caseId,
      amountPaise: contrib.grossAmountPaise,
      reason: 'Payment captured by the gateway',
      meta: { reportedGatewayFeePaise: input.gatewayFeePaise, recordedGatewayFeePaise: gatewayFee },
    })

    // The money arrived after the campaign ended. Record it, but never revive the campaign;
    // the settlement sweep refunds it.
    if (caseRec.stage === 'EXPIRED' || caseRec.stage === 'CLOSED') {
      await writeAudit(tx, {
        action: 'contribution.captured-late',
        actorId: null,
        caseId: contrib.caseId,
        amountPaise: contrib.grossAmountPaise,
        reason: `Payment landed after the campaign ended (${caseRec.stage}); queued for refund`,
        meta: { contributionId: contrib.id, stage: caseRec.stage },
      })
      return { alreadyCaptured: false }
    }

    if (!dispatched && caseRec.stage === 'LIVE') {
      const capturedNet = await capturedNetFor(tx, contrib.caseId)
      if (isThresholdMet(capturedNet, caseRec.goalAmountPaise)) {
        const nextStage = transition('funded', 'LIVE', 'FUNDED')
        await tx.case.update({ where: { id: contrib.caseId }, data: { stage: nextStage } })
        await writeAudit(tx, {
          action: 'case.funded',
          actorId: null,
          caseId: contrib.caseId,
          amountPaise: capturedNet,
          reason: 'Captured net contributions reached the campaign goal',
        })
      }
    }
    return { alreadyCaptured: false }
  })
}

export async function markExpired(db: PrismaClient, input: { caseId: string; actorId: string }) {
  return db.$transaction(async (tx) => {
    // Same lock as captureContribution so a capture and an expiry cannot interleave.
    await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${input.caseId} FOR UPDATE`
    const caseRec = await tx.case.findUnique({ where: { id: input.caseId } })
    if (!caseRec) throw new DomainError('Case not found')
    // Someone else (a capture that met the goal, another settlement run) moved it first.
    if (caseRec.stage !== 'LIVE') return caseRec
    if (caseRec.deadlineAt && caseRec.deadlineAt.getTime() > Date.now()) {
      throw new DomainError('Campaign deadline has not yet passed')
    }
    const capturedNet = await capturedNetFor(tx, input.caseId)
    if (isThresholdMet(capturedNet, caseRec.goalAmountPaise)) {
      throw new DomainError('A campaign that met its goal cannot expire')
    }

    const nextStage = transition('funded', 'LIVE', 'EXPIRED')
    const updated = await tx.case.update({ where: { id: input.caseId }, data: { stage: nextStage } })
    await writeAudit(tx, {
      action: 'case.expired',
      actorId: input.actorId,
      caseId: input.caseId,
      reason: 'Deadline passed with the goal unmet',
    })
    return updated
  })
}

/** Errors refundContribution has already written a refund.failed audit for. */
const auditedRefundErrors = new WeakSet<object>()

export async function refundContribution(
  db: PrismaClient,
  input: { contributionId: string; actorId: string; reason: string; gateway: RefundGateway },
): Promise<{ alreadyRefunded: boolean }> {
  const existing = await db.contribution.findUnique({ where: { id: input.contributionId } })
  if (!existing) throw new DomainError('Contribution not found')
  if (existing.status === 'REFUNDED') return { alreadyRefunded: true }
  if (existing.status !== 'CAPTURED' && existing.status !== 'REFUND_PENDING') {
    throw new DomainError(`Cannot refund a contribution in status ${existing.status}`)
  }

  const claimed = await db.contribution.updateMany({
    where: { id: input.contributionId, status: 'CAPTURED' },
    data: { status: 'REFUND_PENDING' },
  })
  const contrib = await db.contribution.findUniqueOrThrow({ where: { id: input.contributionId } })
  if (claimed.count === 0) {
    if (contrib.status === 'REFUNDED') return { alreadyRefunded: true }
    if (contrib.status !== 'REFUND_PENDING') {
      throw new DomainError(`Cannot refund a contribution in status ${contrib.status}`)
    }
  }

  const signoffRequired = requiresSignOff(contrib.grossAmountPaise, defaultConfig.signoffLimitPaise)

  let refundId: string
  try {
    if (contrib.razorpayPaymentId) {
      ;({ refundId } = await input.gateway.refund({
        paymentId: contrib.razorpayPaymentId,
        amountPaise: contrib.grossAmountPaise,
        contributionId: contrib.id,
      }))
    } else if (input.gateway.sandbox) {
      ;({ refundId } = await input.gateway.refund({
        paymentId: '',
        amountPaise: contrib.grossAmountPaise,
        contributionId: contrib.id,
      }))
    } else {
      throw new DomainError('No gateway payment on record for this contribution')
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await writeAudit(db, {
      action: 'refund.failed',
      actorId: input.actorId,
      caseId: contrib.caseId,
      amountPaise: contrib.grossAmountPaise,
      reason: input.reason,
      meta: { error: message },
    })
    if (typeof err === 'object' && err !== null) auditedRefundErrors.add(err)
    throw err
  }

  return db.$transaction(async (tx) => {
    const done = await tx.contribution.updateMany({
      where: { id: input.contributionId, status: 'REFUND_PENDING' },
      data: { status: 'REFUNDED', razorpayRefundId: refundId, refundedAt: new Date() },
    })
    // A concurrent caller already finished this refund; it wrote the ledger rows.
    if (done.count !== 1) return { alreadyRefunded: true }
    await tx.ledgerEntry.create({
      data: {
        caseId: contrib.caseId,
        type: 'REFUND',
        amountPaise: contrib.grossAmountPaise,
        note: 'Full gross refund to the backer',
      },
    })
    if (contrib.gatewayFeePaise > 0) {
      await tx.ledgerEntry.create({
        data: {
          caseId: contrib.caseId,
          type: 'FEE',
          amountPaise: contrib.gatewayFeePaise,
          category: 'gatewayFeeAbsorbed',
          note: 'Gateway fee not returned on refund; absorbed by the platform',
        },
      })
    }
    await writeAudit(tx, {
      action: 'refund.issued',
      actorId: input.actorId,
      caseId: contrib.caseId,
      amountPaise: contrib.grossAmountPaise,
      reason: input.reason,
      meta: {
        signoffRequired,
        gatewayFeeReversed: false,
        gatewayFeeAbsorbedPaise: contrib.gatewayFeePaise,
        refundId,
      },
    })
    return { alreadyRefunded: false }
  })
}

export async function markRefundFailed(
  db: PrismaClient,
  input: { razorpayRefundId?: string | null; razorpayPaymentId?: string | null; reason: string },
): Promise<{ reverted: boolean }> {
  const or = [
    ...(input.razorpayRefundId ? [{ razorpayRefundId: input.razorpayRefundId }] : []),
    ...(input.razorpayPaymentId ? [{ razorpayPaymentId: input.razorpayPaymentId }] : []),
  ]
  if (or.length === 0) return { reverted: false }
  const contrib = await db.contribution.findFirst({ where: { OR: or } })
  if (!contrib) return { reverted: false }
  return db.$transaction(async (tx) => {
    const res = await tx.contribution.updateMany({
      where: { id: contrib.id, status: 'REFUNDED' },
      data: { status: 'REFUND_PENDING', refundedAt: null, razorpayRefundId: null },
    })
    if (res.count !== 1) return { reverted: false }
    await writeAudit(tx, {
      action: 'refund.failed-at-gateway',
      actorId: null,
      caseId: contrib.caseId,
      amountPaise: contrib.grossAmountPaise,
      reason: input.reason,
      meta: { contributionId: contrib.id, refundId: input.razorpayRefundId ?? null },
    })
    return { reverted: true }
  })
}

export async function refundExpiredCampaign(
  db: PrismaClient,
  input: { caseId: string; actorId: string; gateway: RefundGateway },
) {
  const caseRec = await db.case.findUnique({ where: { id: input.caseId } })
  if (!caseRec) throw new DomainError('Case not found')
  if (caseRec.stage !== 'EXPIRED') {
    throw new DomainError('Only expired campaigns are refunded in bulk')
  }

  const pending = await db.contribution.findMany({
    where: { caseId: input.caseId, status: { in: ['CAPTURED', 'REFUND_PENDING'] } },
    orderBy: { createdAt: 'asc' },
  })
  let refunded = 0
  let failed = 0
  for (const contrib of pending) {
    try {
      await refundContribution(db, {
        contributionId: contrib.id,
        actorId: input.actorId,
        reason: 'Campaign expired below threshold',
        gateway: input.gateway,
      })
      refunded += 1
    } catch (err) {
      failed += 1
      const message = err instanceof Error ? err.message : String(err)
      console.error(`Refund failed for contribution ${contrib.id}: ${message}`)
      // refundContribution already audits gateway failures; audit the rest here.
      if (!(typeof err === 'object' && err !== null && auditedRefundErrors.has(err))) {
        await writeAudit(db, {
          action: 'refund.failed',
          actorId: input.actorId,
          caseId: input.caseId,
          amountPaise: contrib.grossAmountPaise,
          reason: 'Bulk refund of an expired campaign failed',
          meta: { error: message, contributionId: contrib.id },
        })
      }
    }
  }

  const remaining = await db.contribution.count({
    where: { caseId: input.caseId, status: { in: ['CAPTURED', 'REFUND_PENDING'] } },
  })
  if (remaining > 0) {
    const current = await db.case.findUniqueOrThrow({ where: { id: input.caseId } })
    return { case: current, refunded, failed }
  }

  const nextStage = transition('funded', 'EXPIRED', 'CLOSED')
  const updated = await db.case.update({ where: { id: input.caseId }, data: { stage: nextStage } })
  await writeAudit(db, {
    action: 'case.closed',
    actorId: input.actorId,
    caseId: input.caseId,
    reason: 'Expired campaign closed; all captured contributions refunded',
  })
  return { case: updated, refunded, failed }
}

const FINALIZABLE_STAGES = ['FUNDED', 'ASSIGNED', 'FILED', 'IN_PROGRESS', 'RESOLVED']

export async function finalizeFundedCampaign(db: PrismaClient, input: { caseId: string; actorId: string }) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${input.caseId} FOR UPDATE`
    const caseRec = await tx.case.findUnique({ where: { id: input.caseId } })
    if (!caseRec) throw new DomainError('Case not found')
    if (!FINALIZABLE_STAGES.includes(caseRec.stage)) {
      throw new DomainError('Only funded campaigns can be finalized')
    }
    if (caseRec.finalizedAt) {
      throw new DomainError('Campaign has already been finalized')
    }
    if (caseRec.deadlineAt && caseRec.deadlineAt.getTime() > Date.now()) {
      throw new DomainError('Campaign deadline has not yet passed')
    }

    const capturedNet = await capturedNetFor(tx, input.caseId)
    if (capturedNet < caseRec.goalAmountPaise) {
      throw new DomainError('Campaign is not funded')
    }
    const surplus = capturedNet - caseRec.goalAmountPaise
    if (surplus > 0) {
      const sweepToFund = Math.floor((surplus * defaultConfig.surplusToFundPercent) / 100)
      if (sweepToFund > 0) {
        await tx.ledgerEntry.create({
          data: {
            caseId: input.caseId,
            type: 'SURPLUS_SWEEP',
            amountPaise: sweepToFund,
            category: 'surplusSweep',
            note: `${defaultConfig.surplusToFundPercent}% of campaign surplus to the response fund`,
          },
        })
      }
      await writeAudit(tx, {
        action: 'surplus.swept',
        actorId: input.actorId,
        caseId: input.caseId,
        amountPaise: sweepToFund,
        reason: `Surplus of ${surplus} split with ${defaultConfig.surplusToFundPercent}% to the response fund`,
      })
    }
    return tx.case.update({ where: { id: input.caseId }, data: { finalizedAt: new Date() } })
  })
}
