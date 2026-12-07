import type { PrismaClient } from '@prisma/client'
import { isThresholdMet } from '@pil/domain'
import type { RefundGateway } from './gateway'
import { finalizeFundedCampaign, markExpired, refundExpiredCampaign } from './contributions'

export interface SettlementSummary {
  expired: string[]
  refundedContributions: number
  refundFailures: number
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

  for (const c of cases) {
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
          await markExpired(db, { caseId: c.id, actorId: input.actorId })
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
  return summary
}
