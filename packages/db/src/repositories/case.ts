import type { PrismaClient } from '@prisma/client'
import type { CaseStage, CategoryName, EntryType } from '@pil/domain'

const ENTRY_TYPE_TO_DB = { funded: 'FUNDED', dispatched: 'DISPATCHED' } as const

export function toDbEntryType(entryType: EntryType): 'FUNDED' | 'DISPATCHED' {
  return ENTRY_TYPE_TO_DB[entryType]
}

export function toDbStage(stage: CaseStage): CaseStage {
  return stage
}

export interface CreateSubmissionInput {
  entryType: EntryType
  title: string
  summary: string
  description?: string | null
  category: CategoryName
  region?: string | null
  goalAmountPaise: number
  deadlineAt?: Date | null
  track: 'CAMPAIGN' | 'RESPONSE'
  whatHappened: string
  where?: string | null
  when?: string | null
  applicantName?: string | null
  contact?: string | null
  onBehalfOf?: string | null
  isAnonymous?: boolean
  /** Public reference number for following the review without an account. */
  trackingCode?: string | null
}

export type MatterProgressStatus = 'RECEIVED' | 'REVIEWING' | 'ACCEPTED' | 'LISTED' | 'NOT_TAKEN'

const STAGE_TO_PROGRESS: Record<string, MatterProgressStatus | undefined> = {
  SUBMITTED: 'RECEIVED',
  SCREENING: 'REVIEWING',
  APPROVED: 'ACCEPTED',
  REJECTED: 'NOT_TAKEN',
}

/** Plain progress word for a submitted matter. Any stage past approval counts as listed. */
export function matterProgressStatus(stage: string): MatterProgressStatus {
  return STAGE_TO_PROGRESS[stage] ?? 'LISTED'
}

export interface MatterProgress {
  status: MatterProgressStatus
  createdAt: Date
  /** The case id, only once the matter is publicly listed. */
  publicId: string | null
}

/** Look up a submission by its reference number. Returns progress only, never the person's words. */
export async function getMatterProgressByTrackingCode(
  db: PrismaClient,
  trackingCode: string,
): Promise<MatterProgress | null> {
  const row = await db.submission.findUnique({
    where: { trackingCode },
    select: { createdAt: true, case: { select: { id: true, stage: true } } },
  })
  if (!row) return null
  const status = matterProgressStatus(row.case.stage)
  return { status, createdAt: row.createdAt, publicId: status === 'LISTED' ? row.case.id : null }
}

export class CaseRepository {
  constructor(private db: PrismaClient) {}

  async createSubmission(input: CreateSubmissionInput) {
    return this.db.$transaction(async (tx) => {
      const caseRec = await tx.case.create({
        data: {
          entryType: toDbEntryType(input.entryType),
          title: input.title,
          summary: input.summary,
          description: input.description,
          category: input.category,
          region: input.region,
          stage: 'SUBMITTED',
          goalAmountPaise: input.goalAmountPaise,
          deadlineAt: input.deadlineAt,
        },
      })
      await tx.submission.create({
        data: {
          caseId: caseRec.id,
          track: input.track,
          whatHappened: input.whatHappened,
          where: input.where,
          when: input.when,
          applicantName: input.applicantName,
          contact: input.contact,
          onBehalfOf: input.onBehalfOf,
          isAnonymous: input.isAnonymous ?? false,
          trackingCode: input.trackingCode ?? null,
        },
      })
      return caseRec
    })
  }

  async getById(id: string) {
    return this.db.case.findUnique({
      where: { id },
      include: { submission: true, screening: true },
    })
  }

  async updateStage(id: string, stage: CaseStage) {
    return this.db.case.update({
      where: { id },
      data: { stage: toDbStage(stage) },
    })
  }

  async listByStage(stage: CaseStage) {
    return this.db.case.findMany({ where: { stage: toDbStage(stage) }, orderBy: { createdAt: 'desc' } })
  }
}
