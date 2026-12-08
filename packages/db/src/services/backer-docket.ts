import type { PrismaClient } from '@prisma/client'

/**
 * The backer's docket — a signed-in citizen's own record on the platform.
 *
 * Pledges: the contributions made while signed in, each with its audited fee
 * split and current state, joined to the case it funded.
 * Follows: the cases the citizen is following without pledging.
 *
 * Anonymous pledges (backerId null / 'anonymous') are deliberately invisible
 * here: without a session there is no identity to attach the docket to.
 */

export interface BackerPledge {
  id: string
  caseId: string
  caseMatterNo: number
  caseEntryType: 'FUNDED' | 'DISPATCHED'
  caseTitle: string
  caseRegion: string | null
  caseStage: string
  caseCategory: string
  caseDeadlineAt: Date | null
  caseGoalPaise: number
  caseRaisedPaise: number
  caseIsPublic: boolean
  grossAmountPaise: number
  totalFeePaise: number
  gatewayFeePaise: number
  netToCasePaise: number
  status: 'CAPTURED' | 'REFUND_PENDING' | 'REFUNDED'
  createdAt: Date
}

export interface FollowedCase {
  id: string
  matterNo: number
  entryType: 'FUNDED' | 'DISPATCHED'
  title: string
  region: string | null
  stage: string
  category: string
  deadlineAt: Date | null
  goalPaise: number
  raisedPaise: number
  isPublic: boolean
}

export interface BackerDocket {
  pledges: BackerPledge[]
  followed: FollowedCase[]
  pledgesTotalPaise: number
  netToCasesTotalPaise: number
}

const PUBLIC_STAGES = new Set([
  'LIVE',
  'FUNDED',
  'DISPATCHED',
  'ASSIGNED',
  'FILED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
])

export async function getBackerDocket(db: PrismaClient, input: { userId: string }): Promise<BackerDocket> {
  const { userId } = input
  // The anonymous bucket is not an identity: pledges made signed-out are
  // recorded on the case ledgers but never form a personal docket.
  if (!userId || userId === 'anonymous') {
    return { pledges: [], followed: [], pledgesTotalPaise: 0, netToCasesTotalPaise: 0 }
  }
  const [contributions, follows] = await Promise.all([
    db.contribution.findMany({
      where: { backerId: userId, status: { not: 'PENDING' } },
      include: { case: true },
      orderBy: { createdAt: 'desc' },
    }),
    db.backer.findMany({
      where: { userId, kind: 'FOLLOWER' },
      include: { case: true },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const caseIds = [
    ...new Set([...contributions.map((c) => c.caseId), ...follows.map((f) => f.caseId)]),
  ]
  const raised = caseIds.length > 0
    ? await db.contribution.groupBy({
        by: ['caseId'],
        where: { caseId: { in: caseIds }, status: 'CAPTURED' },
        _sum: { netToCasePaise: true },
      })
    : []
  const raisedByCase = new Map(raised.map((r) => [r.caseId, r._sum.netToCasePaise ?? 0]))

  const pledges: BackerPledge[] = contributions.map((c) => ({
    id: c.id,
    caseId: c.caseId,
    caseMatterNo: c.case.matterNo,
    caseEntryType: c.case.entryType,
    caseTitle: c.case.title,
    caseRegion: c.case.region,
    caseStage: c.case.stage,
    caseCategory: c.case.category,
    caseDeadlineAt: c.case.deadlineAt,
    caseGoalPaise: c.case.goalAmountPaise,
    caseRaisedPaise: raisedByCase.get(c.caseId) ?? 0,
    caseIsPublic: Boolean(c.case.publishedAt) && PUBLIC_STAGES.has(c.case.stage),
    grossAmountPaise: c.grossAmountPaise,
    totalFeePaise: c.totalFeePaise,
    gatewayFeePaise: c.gatewayFeePaise,
    netToCasePaise: c.netToCasePaise,
    status: c.status as BackerPledge['status'],
    createdAt: c.createdAt,
  }))

  const followed: FollowedCase[] = follows.map((f) => ({
    id: f.caseId,
    matterNo: f.case.matterNo,
    entryType: f.case.entryType,
    title: f.case.title,
    region: f.case.region,
    stage: f.case.stage,
    category: f.case.category,
    deadlineAt: f.case.deadlineAt,
    goalPaise: f.case.goalAmountPaise,
    raisedPaise: raisedByCase.get(f.caseId) ?? 0,
    isPublic: Boolean(f.case.publishedAt) && PUBLIC_STAGES.has(f.case.stage),
  }))

  const pledgesTotalPaise = pledges
    .filter((p) => p.status !== 'REFUNDED')
    .reduce((sum, p) => sum + p.grossAmountPaise, 0)
  const netToCasesTotalPaise = pledges
    .filter((p) => p.status === 'CAPTURED')
    .reduce((sum, p) => sum + p.netToCasePaise, 0)

  return { pledges, followed, pledgesTotalPaise, netToCasesTotalPaise }
}
