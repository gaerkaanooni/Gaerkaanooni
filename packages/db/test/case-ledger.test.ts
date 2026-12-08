import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { getTestDb, resetDb } from '@pil/testkit'
import { getCaseLedger, getCourtTrail } from '../src/services/case-ledger'
import { recordDisbursement } from '../src/services/case-progress'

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

describe('getCaseLedger', () => {
  it('totals captures, refunds, sweep and disbursements without leaking payees', async () => {
    const c = await db.case.create({
      data: {
        entryType: 'FUNDED',
        title: 'Ledger case',
        summary: 's',
        category: 'LABOR',
        stage: 'FUNDED',
        goalAmountPaise: 1_000_000,
        publishedAt: new Date(),
        finalizedAt: new Date(),
      },
    })
    const mk = (gross: number, status: 'CAPTURED' | 'REFUNDED', backerId?: string) =>
      db.contribution.create({
        data: {
          caseId: c.id,
          grossAmountPaise: gross,
          totalFeePaise: gross / 20,
          netToCasePaise: gross - gross / 20,
          status,
          backerId,
        },
      })
    await mk(1_000_000, 'CAPTURED', 'b1')
    await mk(400_000, 'CAPTURED')
    await mk(200_000, 'REFUNDED')
    await db.backer.create({ data: { caseId: c.id, kind: 'BACKER', userId: 'b1' } })
    await db.ledgerEntry.create({ data: { caseId: c.id, type: 'SURPLUS_SWEEP', amountPaise: 50_000 } })
    await recordDisbursement(db, {
      caseId: c.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      category: 'FILING',
      amountPaise: 100_000,
      payee: 'Secret Payee',
      note: 'Stamp paper',
    })

    const ledger = await getCaseLedger(db, c.id)
    for (const d of ledger!.disbursements) expect(d).not.toHaveProperty('payee')
    expect(ledger).toMatchObject({
      grossRaisedPaise: 1_400_000,
      feesPaise: 70_000,
      netRaisedPaise: 1_330_000,
      refundedPaise: 200_000,
      sweptToFundPaise: 50_000,
      disbursedPaise: 100_000,
      reservedSurplusPaise: 0,
      balancePaise: 1_180_000,
      goalPaise: 1_000_000,
      backerCount: 1,
    })
    expect(ledger?.disbursements).toHaveLength(1)
    expect(ledger?.disbursements[0]).not.toHaveProperty('payee')
    expect(JSON.stringify(ledger)).not.toContain('Secret Payee')
    expect(JSON.stringify(ledger)).not.toContain('admin_1')
  })
})

describe('getCaseLedger reserved surplus', () => {
  const mkCase = (finalizedAt: Date | null) =>
    db.case.create({
      data: {
        entryType: 'FUNDED',
        title: 'Surplus',
        summary: 's',
        category: 'LABOR',
        stage: 'FUNDED',
        goalAmountPaise: 1_000_000,
        publishedAt: new Date(),
        finalizedAt,
      },
    })
  const capture = (caseId: string, net: number) =>
    db.contribution.create({
      data: { caseId, grossAmountPaise: net, totalFeePaise: 0, netToCasePaise: net, status: 'CAPTURED' },
    })

  it('holds money above the goal out of the balance before finalisation, matching recordDisbursement', async () => {
    const c = await mkCase(null)
    await capture(c.id, 1_400_000)

    const ledger = await getCaseLedger(db, c.id)
    expect(ledger?.reservedSurplusPaise).toBe(400_000)
    expect(ledger?.balancePaise).toBe(1_000_000)

    const spend = (amountPaise: number) =>
      recordDisbursement(db, {
        caseId: c.id,
        actorId: 'admin_1',
        actorRole: 'ADMIN',
        category: 'FILING',
        amountPaise,
        payee: 'P',
        note: 'n',
      })
    await expect(spend(ledger!.balancePaise + 1)).rejects.toThrow(/exceeds the available/i)
    await spend(ledger!.balancePaise)
    expect((await getCaseLedger(db, c.id))?.balancePaise).toBe(0)
  })

  it('has no reserved surplus once the campaign is finalised, or at or below the goal', async () => {
    const done = await mkCase(new Date())
    await capture(done.id, 1_400_000)
    expect((await getCaseLedger(db, done.id))?.reservedSurplusPaise).toBe(0)
    expect((await getCaseLedger(db, done.id))?.balancePaise).toBe(1_400_000)

    const short = await mkCase(null)
    await capture(short.id, 600_000)
    expect((await getCaseLedger(db, short.id))?.reservedSurplusPaise).toBe(0)
    expect((await getCaseLedger(db, short.id))?.balancePaise).toBe(600_000)
  })
})

describe('getCourtTrail', () => {
  it('returns court fields and names of active primary counsel only', async () => {
    const c = await db.case.create({
      data: {
        entryType: 'FUNDED',
        title: 'Trail',
        summary: 's',
        category: 'LABOR',
        stage: 'FILED',
        goalAmountPaise: 100,
        courtName: 'Supreme Court',
        filingRef: 'SLP 9',
      },
    })
    const mkVol = async (email: string, name: string | null) => {
      const u = await db.user.create({ data: { email, name, role: 'LAWYER' } })
      return db.volunteer.create({ data: { userId: u.id, role: 'LAWYER', skills: [] } })
    }
    const a = await mkVol('a@example.com', 'Asha Rao')
    const b = await mkVol('b@example.com', 'Support Person')
    const n = await mkVol('n@example.com', null)
    await db.assignment.create({ data: { caseId: c.id, volunteerId: a.id, kind: 'PRIMARY' } })
    await db.assignment.create({ data: { caseId: c.id, volunteerId: b.id, kind: 'SUPPORT' } })
    await db.assignment.create({ data: { caseId: c.id, volunteerId: n.id, kind: 'PRIMARY' } })

    const trail = await getCourtTrail(db, c.id)
    expect(trail?.counsel).toEqual(['Asha Rao'])
    expect(trail?.courtName).toBe('Supreme Court')
    expect(trail?.filingRef).toBe('SLP 9')
  })
})
