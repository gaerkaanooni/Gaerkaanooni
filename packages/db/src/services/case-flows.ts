import type { PrismaClient } from '@prisma/client'
import { DomainError, isCategory, transition, type CategoryName, type EntryType } from '@pil/domain'
import { CaseRepository } from '../repositories/case'
import { generateReferralTrackingCode } from '../repositories/referrals'
import { writeAudit } from './audit'

export type Affects = 'SELF' | 'MANY' | 'UNSURE'

export interface SubmitCampaignInput {
  /** Defaults to 'funded'. */
  entryType?: EntryType
  /** Derived as "Matter from <where>" when omitted. */
  title?: string | null
  /** Derived from the first 160 characters of whatHappened when omitted. */
  summary?: string | null
  description?: string | null
  category: string
  region?: string | null
  /** Optional at submission; staff set the goal before publishing. Stored as 0 when absent. */
  goalAmountPaise?: number | null
  deadlineAt?: Date | null
  /** Defaults to 'CAMPAIGN'. */
  track?: 'CAMPAIGN' | 'RESPONSE'
  whatHappened: string
  affects?: Affects | null
  urgent?: boolean
  where?: string | null
  when?: string | null
  applicantName?: string | null
  contact?: string | null
  onBehalfOf?: string | null
  isAnonymous?: boolean
}

export interface ScreenCaseInput {
  caseId: string
  decidedBy: string
  isEligible: boolean
  reason: string
  completenessPassed?: boolean
  duplicateOfCaseId?: string | null
}

export interface PublishCampaignInput {
  caseId: string
  actorId?: string | null
  deadlineAt?: Date | null
  title?: string
  summary?: string
  description?: string
  category?: string
  region?: string
  goalAmountPaise?: number
}

export const MAX_PUBLIC_TITLE = 90
export const MAX_PUBLIC_SUMMARY = 200
export const MIN_GOAL_PAISE = 100_000

const CHANGED_ELSEWHERE = 'This matter was changed by someone else. Reload and try again.'

const AFFECTS: readonly string[] = ['SELF', 'MANY', 'UNSURE']

/** First `max` characters of text, cut at a word boundary, with an ellipsis when shortened. */
export function summarizeText(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002'
}

function assertRequired(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(`${field} is required`)
  }
}

function toDomainEntryType(dbEntryType: string): EntryType {
  return dbEntryType === 'FUNDED' ? 'funded' : 'dispatched'
}

export async function submitCampaign(db: PrismaClient, input: SubmitCampaignInput) {
  assertRequired(input.whatHappened, 'whatHappened')
  const where = typeof input.where === 'string' ? input.where.trim() : ''
  const title = input.title?.trim() || (where ? `Matter from ${where}` : '')
  assertRequired(title, 'title')
  const summary = input.summary?.trim() || summarizeText(input.whatHappened)
  assertRequired(summary, 'summary')
  if (!isCategory(input.category)) {
    throw new DomainError(`Invalid category: ${input.category}`)
  }
  if (input.affects != null && !AFFECTS.includes(input.affects)) {
    throw new DomainError(`Invalid affects: ${input.affects}`)
  }
  let goalAmountPaise = 0
  if (input.goalAmountPaise != null) {
    if (!Number.isInteger(input.goalAmountPaise) || input.goalAmountPaise <= 0) {
      throw new DomainError('goalAmountPaise must be a positive integer')
    }
    goalAmountPaise = input.goalAmountPaise
  }

  const repo = new CaseRepository(db)
  let caseRec: Awaited<ReturnType<CaseRepository['createSubmission']>> | null = null
  let trackingCode = ''
  for (let attempt = 0; attempt < 5 && !caseRec; attempt++) {
    trackingCode = generateReferralTrackingCode()
    try {
      caseRec = await repo.createSubmission({
        ...input,
        entryType: input.entryType ?? 'funded',
        track: input.track ?? 'CAMPAIGN',
        title,
        summary,
        goalAmountPaise,
        category: input.category,
        trackingCode,
      })
    } catch (err) {
      if (!isUniqueViolation(err)) throw err
    }
  }
  if (!caseRec) throw new DomainError('Could not issue a reference number. Please try again.')
  await writeAudit(db, {
    action: 'submission.created',
    actorId: null,
    caseId: caseRec.id,
    reason: 'Public submission received',
    meta: { affects: input.affects ?? null, urgent: input.urgent ?? false },
  })
  return { ...caseRec, trackingCode }
}

export async function screenCase(db: PrismaClient, input: ScreenCaseInput) {
  assertRequired(input.decidedBy, 'decidedBy')
  assertRequired(input.reason, 'reason')

  const caseRec = await db.case.findUnique({ where: { id: input.caseId } })
  if (!caseRec) throw new DomainError('Case not found')
  if (caseRec.entryType !== 'FUNDED') {
    throw new DomainError('Dispatched-track cases use the verification flow instead of screening')
  }

  const entryType = toDomainEntryType(caseRec.entryType)
  const outcome = input.isEligible ? 'APPROVED' : 'REJECTED'
  const inScreening = transition(entryType, caseRec.stage as never, 'SCREENING')
  const nextStage = transition(entryType, inScreening, outcome)

  await db.$transaction(async (tx) => {
    const moved = await tx.case.updateMany({
      where: { id: input.caseId, stage: caseRec.stage },
      data: { stage: nextStage },
    })
    if (moved.count === 0) throw new DomainError(CHANGED_ELSEWHERE)
    await tx.screening.upsert({
      where: { caseId: input.caseId },
      create: {
        caseId: input.caseId,
        completenessPassed: input.completenessPassed ?? true,
        duplicateOfCaseId: input.duplicateOfCaseId,
        isEligible: input.isEligible,
        reason: input.reason,
        decidedBy: input.decidedBy,
        decidedAt: new Date(),
      },
      update: {
        completenessPassed: input.completenessPassed ?? true,
        duplicateOfCaseId: input.duplicateOfCaseId,
        isEligible: input.isEligible,
        reason: input.reason,
        decidedBy: input.decidedBy,
        decidedAt: new Date(),
      },
    })
    await writeAudit(tx, {
      action: 'case.screened',
      actorId: input.decidedBy,
      caseId: input.caseId,
      reason: `${input.isEligible ? 'Approved' : 'Rejected'} for public interest litigation: ${input.reason}`,
    })
  })
}

export async function publishCampaign(db: PrismaClient, input: PublishCampaignInput) {
  const caseRec = await db.case.findUnique({ where: { id: input.caseId } })
  if (!caseRec) throw new DomainError('Case not found')

  const nextStage = transition(toDomainEntryType(caseRec.entryType), caseRec.stage as never, 'LIVE')

  const fields: { title?: string; summary?: string; description?: string; category?: CategoryName; region?: string; goalAmountPaise?: number } = {}
  if (input.title !== undefined) {
    assertRequired(input.title, 'title')
    if (input.title.trim().length > MAX_PUBLIC_TITLE) {
      throw new DomainError(`title must be at most ${MAX_PUBLIC_TITLE} characters`)
    }
    fields.title = input.title.trim()
  }
  if (input.summary !== undefined) {
    assertRequired(input.summary, 'summary')
    if (input.summary.trim().length > MAX_PUBLIC_SUMMARY) {
      throw new DomainError(`summary must be at most ${MAX_PUBLIC_SUMMARY} characters`)
    }
    fields.summary = input.summary.trim()
  }
  if (input.description !== undefined) {
    assertRequired(input.description, 'description')
    fields.description = input.description.trim()
  }
  if (input.category !== undefined) {
    if (!isCategory(input.category)) throw new DomainError(`Invalid category: ${input.category}`)
    fields.category = input.category
  }
  if (input.region !== undefined) {
    assertRequired(input.region, 'region')
    fields.region = input.region.trim()
  }
  if (input.goalAmountPaise !== undefined) {
    if (!Number.isInteger(input.goalAmountPaise) || input.goalAmountPaise < MIN_GOAL_PAISE) {
      throw new DomainError('The funding goal must be at least ₹1,000')
    }
    fields.goalAmountPaise = input.goalAmountPaise
  }

  if ((fields.goalAmountPaise ?? caseRec.goalAmountPaise) <= 0) {
    throw new DomainError('Set a funding goal before publishing')
  }
  const deadlineAt = input.deadlineAt ?? caseRec.deadlineAt
  if (!deadlineAt) {
    throw new DomainError('A campaign launch requires a deadline')
  }
  if (deadlineAt.getTime() <= Date.now()) {
    throw new DomainError('A campaign deadline must be in the future')
  }

  const now = new Date()
  return db.$transaction(async (tx) => {
    const moved = await tx.case.updateMany({
      where: { id: input.caseId, stage: caseRec.stage },
      data: { ...fields, stage: nextStage, deadlineAt, publishedAt: now, activeSinceAt: now },
    })
    if (moved.count === 0) throw new DomainError(CHANGED_ELSEWHERE)
    await writeAudit(tx, {
      action: 'case.launched',
      actorId: input.actorId,
      caseId: input.caseId,
      reason: 'Campaign went live with a public funding goal',
    })
    return tx.case.findUniqueOrThrow({ where: { id: input.caseId } })
  })
}
