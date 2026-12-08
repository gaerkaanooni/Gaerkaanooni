import { Prisma, type PrismaClient } from '@prisma/client'
import {
  DomainError,
  createAuditEntry,
  defaultConfig,
  requiresSignOff,
  transition,
  type CaseStage,
} from '@pil/domain'
import { toDbAudit } from './audit'

type Tx = Prisma.TransactionClient

export type DisbursementCategoryName = 'COURT_FEE' | 'LAWYER_DISBURSEMENT' | 'FILING' | 'MISC'

const CATEGORY_WORDS: Record<DisbursementCategoryName, string> = {
  COURT_FEE: 'court fee',
  LAWYER_DISBURSEMENT: 'counsel expenses',
  FILING: 'filing costs',
  MISC: 'other costs',
}

export const DISBURSABLE_STAGES: readonly string[] = ['FUNDED', 'ASSIGNED', 'FILED', 'IN_PROGRESS', 'RESOLVED']

function required(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(`${field} is required`)
  }
  return value.trim()
}

function formatRupees(paise: number): string {
  const rupees = paise / 100
  const fractionDigits = paise % 100 === 0 ? 0 : 2
  return `Rs ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(rupees)}`
}

/** Locks the case row for the rest of the transaction and returns it. */
async function lockCase(tx: Tx, caseId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Case" WHERE "id" = ${caseId} FOR UPDATE`
  const caseRec = await tx.case.findUnique({ where: { id: caseId } })
  if (!caseRec) throw new DomainError('Case not found')
  if (caseRec.entryType !== 'FUNDED') {
    throw new DomainError('Only funded-track cases follow the court lifecycle')
  }
  return caseRec
}

interface StepInput {
  caseId: string
  actorId: string
  to: CaseStage
  auditAction: string
  auditReason: string
  updateTitle: string
  updateBody: string
  data?: Prisma.CaseUncheckedUpdateInput
  precheck?: (tx: Tx) => Promise<void>
}

async function runStep(db: PrismaClient, step: StepInput) {
  return db.$transaction(async (tx) => {
    const caseRec = await lockCase(tx, step.caseId)
    const next = transition('funded', caseRec.stage as CaseStage, step.to)
    if (step.precheck) await step.precheck(tx)
    const updated = await tx.case.update({
      where: { id: step.caseId },
      data: { ...step.data, stage: next },
    })
    await tx.caseUpdate.create({
      data: {
        caseId: step.caseId,
        authorId: step.actorId,
        title: step.updateTitle,
        body: step.updateBody,
        published: true,
      },
    })
    await tx.auditLog.create({
      data: toDbAudit(
        createAuditEntry({
          action: step.auditAction,
          actorId: step.actorId,
          caseId: step.caseId,
          reason: step.auditReason,
          meta: { from: caseRec.stage, to: next },
        }),
      ),
    })
    return updated
  })
}

export async function assignCounsel(db: PrismaClient, input: { caseId: string; actorId: string }) {
  return runStep(db, {
    caseId: input.caseId,
    actorId: input.actorId,
    to: 'ASSIGNED',
    auditAction: 'case.assigned',
    auditReason: 'Counsel assigned to the funded case',
    updateTitle: 'Counsel assigned',
    updateBody: 'A volunteer lawyer has taken on this matter and will prepare the filing.',
    precheck: async (tx) => {
      const primary = await tx.assignment.count({
        where: { caseId: input.caseId, kind: 'PRIMARY', status: 'ACTIVE' },
      })
      if (primary > 0) return
      // Approved volunteer requests start as SUPPORT. The longest-standing active
      // lawyer on the matter becomes its primary counsel at this step.
      const lead = await tx.assignment.findFirst({
        where: { caseId: input.caseId, status: 'ACTIVE', volunteer: { role: 'LAWYER' } },
        orderBy: { assignedAt: 'asc' },
      })
      if (!lead) {
        throw new DomainError('Approve a volunteer lawyer for this matter before marking counsel assigned')
      }
      await tx.assignment.update({ where: { id: lead.id }, data: { kind: 'PRIMARY' } })
    },
  })
}

export async function markFiled(
  db: PrismaClient,
  input: { caseId: string; actorId: string; courtName: string; filingRef: string; filedAt?: Date },
) {
  const courtName = required(input.courtName, 'courtName')
  const filingRef = required(input.filingRef, 'filingRef')
  const filedAt = input.filedAt ?? new Date()
  if (Number.isNaN(filedAt.getTime())) throw new DomainError('filedAt is not a valid date')
  return runStep(db, {
    caseId: input.caseId,
    actorId: input.actorId,
    to: 'FILED',
    auditAction: 'case.filed',
    auditReason: `Filed in ${courtName}, reference ${filingRef}`,
    updateTitle: 'Filed in court',
    updateBody: `The petition was filed in ${courtName}. Filing reference: ${filingRef}.`,
    data: { courtName, filingRef, filedAt },
  })
}

export async function markInProgress(
  db: PrismaClient,
  input: { caseId: string; actorId: string; note: string },
) {
  const note = required(input.note, 'note')
  return runStep(db, {
    caseId: input.caseId,
    actorId: input.actorId,
    to: 'IN_PROGRESS',
    auditAction: 'case.in-progress',
    auditReason: 'Hearings under way',
    updateTitle: 'Hearings under way',
    updateBody: note,
  })
}

export async function markResolved(
  db: PrismaClient,
  input: { caseId: string; actorId: string; outcomeSummary: string },
) {
  const outcomeSummary = required(input.outcomeSummary, 'outcomeSummary')
  if (outcomeSummary.length < 20) {
    throw new DomainError('outcomeSummary must be at least 20 characters')
  }
  return runStep(db, {
    caseId: input.caseId,
    actorId: input.actorId,
    to: 'RESOLVED',
    auditAction: 'case.resolved',
    auditReason: 'Matter resolved',
    updateTitle: 'Matter resolved',
    updateBody: outcomeSummary,
    data: { outcomeSummary, resolvedAt: new Date() },
  })
}

export interface RecordDisbursementInput {
  caseId: string
  actorId: string
  actorRole: string
  category: DisbursementCategoryName
  amountPaise: number
  payee: string
  note: string
}

export async function recordDisbursement(db: PrismaClient, input: RecordDisbursementInput) {
  if (!(input.category in CATEGORY_WORDS)) {
    throw new DomainError(`Invalid disbursement category: ${String(input.category)}`)
  }
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new DomainError('amountPaise must be a positive integer')
  }
  const payee = required(input.payee, 'payee')
  const note = required(input.note, 'note')

  return db.$transaction(async (tx) => {
    const caseRec = await lockCase(tx, input.caseId)
    if (!DISBURSABLE_STAGES.includes(caseRec.stage)) {
      throw new DomainError('Funds can be released only once the campaign is funded')
    }

    const [captured, disbursed, swept] = await Promise.all([
      tx.contribution.aggregate({
        where: { caseId: input.caseId, status: 'CAPTURED' },
        _sum: { netToCasePaise: true },
      }),
      tx.disbursement.aggregate({ where: { caseId: input.caseId }, _sum: { amountPaise: true } }),
      tx.ledgerEntry.aggregate({
        where: { caseId: input.caseId, type: 'SURPLUS_SWEEP' },
        _sum: { amountPaise: true },
      }),
    ])
    const capturedNet = captured._sum.netToCasePaise ?? 0
    const base = caseRec.finalizedAt
      ? capturedNet - (swept._sum.amountPaise ?? 0)
      : Math.min(caseRec.goalAmountPaise, capturedNet)
    const available = base - (disbursed._sum.amountPaise ?? 0)
    if (input.amountPaise > available) {
      throw new DomainError('Disbursement exceeds the available case balance')
    }

    const signoffRequired = requiresSignOff(input.amountPaise, defaultConfig.signoffLimitPaise)
    const row = await tx.disbursement.create({
      data: {
        caseId: input.caseId,
        category: input.category,
        amountPaise: input.amountPaise,
        payee,
        note,
        recordedBy: input.actorId,
        approvedBy: input.actorId,
        approvedAt: new Date(),
        signoffRequired,
      },
    })
    await tx.ledgerEntry.create({
      data: {
        caseId: input.caseId,
        type: 'DISBURSEMENT',
        amountPaise: input.amountPaise,
        category: input.category,
        note,
      },
    })
    await tx.caseUpdate.create({
      data: {
        caseId: input.caseId,
        authorId: input.actorId,
        title: 'Funds released',
        body: `${formatRupees(input.amountPaise)} released for ${CATEGORY_WORDS[input.category]}: ${note}`,
        published: true,
      },
    })
    await tx.auditLog.create({
      data: toDbAudit(
        createAuditEntry({
          action: 'disbursement.recorded',
          actorId: input.actorId,
          caseId: input.caseId,
          amountPaise: input.amountPaise,
          reason: `Released for ${CATEGORY_WORDS[input.category]}: ${note}`,
          meta: { category: input.category, payee, signoffRequired, actorRole: input.actorRole },
        }),
      ),
    })
    return row
  })
}
