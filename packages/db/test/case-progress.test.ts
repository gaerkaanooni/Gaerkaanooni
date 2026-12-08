import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { DomainError, InvalidTransitionError } from '@pil/domain'
import { getTestDb, resetDb } from '@pil/testkit'
import {
  assignCounsel,
  markFiled,
  markInProgress,
  markResolved,
  recordDisbursement,
} from '../src/services/case-progress'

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

async function makeCase(stage: 'FUNDED' | 'LIVE' | 'ASSIGNED' = 'FUNDED', goal = 1_000_000) {
  return db.case.create({
    data: {
      entryType: 'FUNDED',
      title: 'Test matter',
      summary: 'A summary',
      category: 'ENVIRONMENT',
      stage,
      goalAmountPaise: goal,
      publishedAt: new Date(),
    },
  })
}

async function capture(caseId: string, netToCasePaise: number) {
  await db.contribution.create({
    data: {
      caseId,
      grossAmountPaise: netToCasePaise,
      netToCasePaise,
      status: 'CAPTURED',
      capturedAt: new Date(),
    },
  })
}

async function addPrimary(caseId: string, name = 'Meera Iyer') {
  const user = await db.user.create({ data: { email: `${Math.random()}@example.com`, name, role: 'LAWYER' } })
  const vol = await db.volunteer.create({ data: { userId: user.id, role: 'LAWYER', skills: [] } })
  await db.assignment.create({ data: { caseId, volunteerId: vol.id, kind: 'PRIMARY', status: 'ACTIVE' } })
}

const disburse = (caseId: string, amountPaise: number) =>
  recordDisbursement(db, {
    caseId,
    actorId: 'admin_1',
    actorRole: 'ADMIN',
    category: 'COURT_FEE',
    amountPaise,
    payee: 'Registrar',
    note: 'Petition fee',
  })

describe('court lifecycle', () => {
  it('refuses assignCounsel without an active primary assignment', async () => {
    const c = await makeCase()
    await expect(assignCounsel(db, { caseId: c.id, actorId: 'l1' })).rejects.toThrow(
      'Approve a volunteer lawyer for this matter before marking a lawyer assigned',
    )
    expect((await db.case.findUnique({ where: { id: c.id } }))?.stage).toBe('FUNDED')
  })

  it('promotes an ACTIVE SUPPORT assignment by a volunteer lawyer to PRIMARY', async () => {
    const c = await makeCase()
    const user = await db.user.create({ data: { email: `${Math.random()}@example.com`, name: 'Ravi Menon', role: 'LAWYER' } })
    const vol = await db.volunteer.create({ data: { userId: user.id, role: 'LAWYER', skills: [] } })
    const a = await db.assignment.create({ data: { caseId: c.id, volunteerId: vol.id, kind: 'SUPPORT', status: 'ACTIVE' } })

    const updated = await assignCounsel(db, { caseId: c.id, actorId: 'l1' })
    expect(updated.stage).toBe('ASSIGNED')
    expect((await db.assignment.findUnique({ where: { id: a.id } }))?.kind).toBe('PRIMARY')
  })

  it('refuses assignCounsel when the only volunteer on the matter is not a lawyer', async () => {
    const c = await makeCase()
    const user = await db.user.create({ data: { email: `${Math.random()}@example.com`, name: 'Vera Fyer', role: 'INTERN' } })
    const vol = await db.volunteer.create({ data: { userId: user.id, role: 'VERIFIER', skills: [] } })
    const a = await db.assignment.create({ data: { caseId: c.id, volunteerId: vol.id, kind: 'SUPPORT', status: 'ACTIVE' } })

    await expect(assignCounsel(db, { caseId: c.id, actorId: 'l1' })).rejects.toThrow(
      'Approve a volunteer lawyer for this matter before marking a lawyer assigned',
    )
    expect((await db.case.findUnique({ where: { id: c.id } }))?.stage).toBe('FUNDED')
    expect((await db.assignment.findUnique({ where: { id: a.id } }))?.kind).toBe('SUPPORT')
  })

  it('walks FUNDED to RESOLVED with one public update and audit row per step', async () => {
    const c = await makeCase()
    await addPrimary(c.id)
    await assignCounsel(db, { caseId: c.id, actorId: 'l1' })
    await markFiled(db, { caseId: c.id, actorId: 'l1', courtName: 'Delhi High Court', filingRef: 'WP(C) 123/2026' })
    await markInProgress(db, { caseId: c.id, actorId: 'l1', note: 'First hearing listed.' })
    await markResolved(db, { caseId: c.id, actorId: 'l1', outcomeSummary: 'The court directed the agency to act.' })

    const rec = await db.case.findUnique({ where: { id: c.id } })
    expect(rec?.stage).toBe('RESOLVED')
    expect(rec?.courtName).toBe('Delhi High Court')
    expect(rec?.filingRef).toBe('WP(C) 123/2026')
    expect(rec?.filedAt).toBeInstanceOf(Date)
    expect(rec?.resolvedAt).toBeInstanceOf(Date)
    expect(rec?.outcomeSummary).toContain('directed')

    const updates = await db.caseUpdate.findMany({ where: { caseId: c.id, published: true } })
    expect(updates.map((u) => u.title).sort()).toEqual(
      ['Lawyer assigned', 'Filed in court', 'Hearings under way', 'Matter resolved'].sort(),
    )
    const filed = updates.find((u) => u.title === 'Filed in court')
    expect(filed?.body).toContain('Delhi High Court')
    expect(filed?.body).toContain('WP(C) 123/2026')
    for (const action of ['case.assigned', 'case.filed', 'case.in-progress', 'case.resolved']) {
      expect(await db.auditLog.count({ where: { caseId: c.id, action } })).toBe(1)
    }
  })

  it('rejects illegal jumps and missing fields', async () => {
    const c = await makeCase()
    await expect(
      markFiled(db, { caseId: c.id, actorId: 'l1', courtName: 'Court', filingRef: 'R1' }),
    ).rejects.toThrow(InvalidTransitionError)
    await expect(markInProgress(db, { caseId: c.id, actorId: 'l1', note: 'x' })).rejects.toThrow(DomainError)
    const a = await makeCase('ASSIGNED')
    await expect(markFiled(db, { caseId: a.id, actorId: 'l1', courtName: ' ', filingRef: 'R1' })).rejects.toThrow(
      DomainError,
    )
    await expect(markResolved(db, { caseId: a.id, actorId: 'l1', outcomeSummary: 'too short' })).rejects.toThrow(
      DomainError,
    )
  })
})

describe('recordDisbursement', () => {
  it('rejects over-balance and caps at the goal before finalisation', async () => {
    const c = await makeCase('FUNDED', 1_000_000)
    await capture(c.id, 1_200_000) // surplus 200_000 not spendable yet
    await expect(disburse(c.id, 1_000_001)).rejects.toThrow('Disbursement exceeds the available case balance')
    await disburse(c.id, 1_000_000)
    await expect(disburse(c.id, 1)).rejects.toThrow('Disbursement exceeds the available case balance')
  })

  it('writes disbursement, ledger entry, public update and audit row', async () => {
    const c = await makeCase('FUNDED', 1_000_000)
    await capture(c.id, 1_000_000)
    const row = await disburse(c.id, 1_200_000 - 200_000 - 880_000) // 120_000 paise = Rs 1,200
    expect(row.signoffRequired).toBe(false)
    expect(row.approvedBy).toBe('admin_1')
    const ledger = await db.ledgerEntry.findFirst({ where: { caseId: c.id, type: 'DISBURSEMENT' } })
    expect(ledger?.amountPaise).toBe(120_000)
    expect(ledger?.category).toBe('COURT_FEE')
    const audit = await db.auditLog.findFirst({ where: { caseId: c.id, action: 'disbursement.recorded' } })
    expect(audit?.amountPaise).toBe(120_000)
    const update = await db.caseUpdate.findFirst({ where: { caseId: c.id, title: 'Funds released' } })
    expect(update?.body).toBe('Rs 1,200 released for court fee: Petition fee')
    expect(update?.body).not.toContain('Registrar')
  })

  it('flags large amounts as needing sign-off', async () => {
    const c = await makeCase('FUNDED', 5_000_000)
    await capture(c.id, 5_000_000)
    expect((await disburse(c.id, 2_500_000)).signoffRequired).toBe(true)
  })

  it('subtracts the sweep once finalised and refuses non-disbursable stages', async () => {
    const c = await makeCase('FUNDED', 1_000_000)
    await capture(c.id, 1_200_000)
    await db.case.update({ where: { id: c.id }, data: { finalizedAt: new Date() } })
    await db.ledgerEntry.create({ data: { caseId: c.id, type: 'SURPLUS_SWEEP', amountPaise: 50_000 } })
    await expect(disburse(c.id, 1_150_001)).rejects.toThrow('exceeds')
    await disburse(c.id, 1_150_000)

    const live = await makeCase('LIVE')
    await capture(live.id, 1_000_000)
    await expect(disburse(live.id, 100)).rejects.toThrow(DomainError)
  })

  it('lets exactly one of two concurrent over-balance disbursements succeed', async () => {
    const c = await makeCase('FUNDED', 1_000_000)
    await capture(c.id, 1_000_000)
    const results = await Promise.allSettled([disburse(c.id, 600_000), disburse(c.id, 600_000)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1)
    expect(await db.disbursement.count({ where: { caseId: c.id } })).toBe(1)
  })
})
