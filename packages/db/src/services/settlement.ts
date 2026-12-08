import type { PrismaClient } from '@prisma/client'
import { isThresholdMet } from '@pil/domain'
import type { RefundGateway } from './gateway'
import { finalizeFundedCampaign, markExpired, refundContribution, refundExpiredCampaign } from './contributions'

export interface SettlementSummary {
  expired: string[]
  refundedContributions: number
  refundFailures: number
  /** Contributions refunded because their payment landed after the campaign ended. */
  lateRefunds: number
  finalized: string[]
  errors: { caseId: string; message: string }[]
}

const FINALIZABLE_STAGES = ['FUNDED', 'ASSIGNED', 'FILED', 'IN_PROGRESS', 'RESOLVED'] as const

/**
 * Deadline settlement for funded-track campaigns: refund the ones that missed their goal and
 * sweep the surplus of the ones that met it. Safe to re-run; each case is processed on its own.
 */
export async function runDeadlineSettlement(
  db: PrismaClient,
  input: { actorId: string; gateway: RefundGateway; now?: Date; caseId?: string },
): Promise<SettlementSummary> {
  const now = input.now ?? new Date()
  const summary: SettlementSummary = {
    expired: [],
    refundedContributions: 0,
    refundFailures: 0,
    lateRefunds: 0,
    finalized: [],
    errors: [],
  }

  const cases = await db.case.findMany({
    where: {
      entryType: 'FUNDED',
      deadlineAt: { lte: now },
      ...(input.caseId ? { id: input.caseId } : {}),
      OR: [
        { stage: { in: ['LIVE', 'EXPIRED'] } },
        { stage: { in: [...FINALIZABLE_STAGES] }, finalizedAt: null },
      ],
    },
    orderBy: { deadlineAt: 'asc' },
  })

  const handled = new Set<string>()
  for (const c of cases) {
    handled.add(c.id)
    try {
      const agg = await db.contribution.aggregate({
        where: { caseId: c.id, status: 'CAPTURED' },
        _sum: { netToCasePaise: true },
      })
      const capturedNet = agg._sum.netToCasePaise ?? 0
      const met = isThresholdMet(capturedNet, c.goalAmountPaise)

      if (c.stage === 'LIVE' || c.stage === 'EXPIRED') {
        if (c.stage === 'LIVE') {
          if (met) continue
          const after = await markExpired(db, { caseId: c.id, actorId: input.actorId })
          // A capture may have funded the case first; leave it for the next run.
          if (after.stage !== 'EXPIRED') continue
          summary.expired.push(c.id)
        }
        const res = await refundExpiredCampaign(db, {
          caseId: c.id,
          actorId: input.actorId,
          gateway: input.gateway,
        })
        summary.refundedContributions += res.refunded
        summary.refundFailures += res.failed
      } else if (met) {
        await finalizeFundedCampaign(db, { caseId: c.id, actorId: input.actorId })
        summary.finalized.push(c.id)
      }
    } catch (err) {
      summary.errors.push({ caseId: c.id, message: err instanceof Error ? err.message : String(err) })
    }
  }

  // Late sweep: payments that landed after a campaign already expired or closed.
  const lateCases = await db.case.findMany({
    where: {
      entryType: 'FUNDED',
      stage: { in: ['EXPIRED', 'CLOSED'] },
      finalizedAt: null,
      ...(input.caseId ? { id: input.caseId } : {}),
      contributions: { some: { status: { in: ['CAPTURED', 'REFUND_PENDING'] } } },
    },
    orderBy: { deadlineAt: 'asc' },
  })
  for (const c of lateCases) {
    if (handled.has(c.id)) continue
    try {
      if (c.stage === 'EXPIRED') {
        const res = await refundExpiredCampaign(db, { caseId: c.id, actorId: input.actorId, gateway: input.gateway })
        summary.lateRefunds += res.refunded
        summary.refundFailures += res.failed
        continue
      }
      const pending = await db.contribution.findMany({
        where: { caseId: c.id, status: { in: ['CAPTURED', 'REFUND_PENDING'] } },
        orderBy: { createdAt: 'asc' },
      })
      for (const contrib of pending) {
        try {
          const res = await refundContribution(db, {
            contributionId: contrib.id,
            actorId: input.actorId,
            reason: 'Payment landed after the campaign ended',
            gateway: input.gateway,
          })
          if (!res.alreadyRefunded) summary.lateRefunds += 1
        } catch (err) {
          summary.refundFailures += 1
          console.error(
            `Late refund failed for contribution ${contrib.id}: ${err instanceof Error ? err.message : String(err)}`,
          )
        }
      }
    } catch (err) {
      summary.errors.push({ caseId: c.id, message: err instanceof Error ? err.message : String(err) })
    }
  }
  return summary
}
