import type { PrismaClient } from '@prisma/client'

export interface CaseLedger {
  grossRaisedPaise: number
  feesPaise: number
  netRaisedPaise: number
  refundedPaise: number
  sweptToFundPaise: number
  disbursedPaise: number
  /** Money above the goal before the deadline settlement: not spendable until it is split. */
  reservedSurplusPaise: number
  balancePaise: number
  goalPaise: number
  backerCount: number
  disbursements: { id: string; category: string; amountPaise: number; note: string | null; createdAt: Date }[]
  finalizedAt: Date | null
}

export interface CourtTrail {
  stage: string
  courtName: string | null
  filingRef: string | null
  filedAt: Date | null
  resolvedAt: Date | null
  outcomeSummary: string | null
  counsel: string[]
}

export async function getCaseLedger(db: PrismaClient, caseId: string): Promise<CaseLedger | null> {
  const caseRec = await db.case.findUnique({ where: { id: caseId } })
  if (!caseRec) return null

  const [captured, refunded, swept, rows, backerCount] = await Promise.all([
    db.contribution.aggregate({
      where: { caseId, status: 'CAPTURED' },
      _sum: { grossAmountPaise: true, totalFeePaise: true, netToCasePaise: true },
    }),
    db.contribution.aggregate({ where: { caseId, status: 'REFUNDED' }, _sum: { grossAmountPaise: true } }),
    db.ledgerEntry.aggregate({ where: { caseId, type: 'SURPLUS_SWEEP' }, _sum: { amountPaise: true } }),
    // Explicit select: the payee is confidential and must never be loaded on the
    // public path. In development React serialises awaited values into the page
    // for debugging, so a row that is merely fetched can end up in the HTML.
    db.disbursement.findMany({
      where: { caseId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, category: true, amountPaise: true, note: true, createdAt: true },
    }),
    // Backer and Contribution share no FK (Backer.userId = Contribution.backerId), so count
    // distinct payers from contributions: people who actually paid, not everyone who opened a checkout.
    db.contribution
      .groupBy({
        by: ['backerId'],
        where: { caseId: caseId, backerId: { not: null }, status: { in: ['CAPTURED', 'REFUND_PENDING', 'REFUNDED'] } },
      })
      .then((rows) => rows.length),
  ])

  const netRaisedPaise = captured._sum.netToCasePaise ?? 0
  const sweptToFundPaise = swept._sum.amountPaise ?? 0
  const disbursedPaise = rows.reduce((sum, r) => sum + r.amountPaise, 0)
  const reservedSurplusPaise = caseRec.finalizedAt ? 0 : Math.max(0, netRaisedPaise - caseRec.goalAmountPaise)

  return {
    grossRaisedPaise: captured._sum.grossAmountPaise ?? 0,
    feesPaise: captured._sum.totalFeePaise ?? 0,
    netRaisedPaise,
    refundedPaise: refunded._sum.grossAmountPaise ?? 0,
    sweptToFundPaise,
    disbursedPaise,
    reservedSurplusPaise,
    balancePaise: netRaisedPaise - sweptToFundPaise - disbursedPaise - reservedSurplusPaise,
    goalPaise: caseRec.goalAmountPaise,
    backerCount,
    disbursements: rows.map((r) => ({
      id: r.id,
      category: r.category,
      amountPaise: r.amountPaise,
      note: r.note,
      createdAt: r.createdAt,
    })),
    finalizedAt: caseRec.finalizedAt,
  }
}

export async function getCourtTrail(db: PrismaClient, caseId: string): Promise<CourtTrail | null> {
  const caseRec = await db.case.findUnique({
    where: { id: caseId },
    include: {
      assignments: {
        where: { kind: 'PRIMARY', status: 'ACTIVE' },
        orderBy: { assignedAt: 'asc' },
        include: { volunteer: { include: { user: { select: { name: true } } } } },
      },
    },
  })
  if (!caseRec) return null
  return {
    stage: caseRec.stage,
    courtName: caseRec.courtName,
    filingRef: caseRec.filingRef,
    filedAt: caseRec.filedAt,
    resolvedAt: caseRec.resolvedAt,
    outcomeSummary: caseRec.outcomeSummary,
    counsel: caseRec.assignments
      .map((a) => a.volunteer.user.name)
      .filter((n): n is string => typeof n === 'string' && n.length > 0),
  }
}
