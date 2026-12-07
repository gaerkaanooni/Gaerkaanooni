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
    const mk = (gross: number, status: 'CAPTURED' | 'REFUNDED') =>
      db.contribution.create({
        data: {
          caseId: c.id,
          grossAmountPaise: gross,
          totalFeePaise: gross / 20,
          netToCasePaise: gross - gross / 20,
          status,
        },
      })
    await mk(1_000_000, 'CAPTURED')
    await mk(400_000, 'CAPTURED')
    await mk(200_000, 'REFUNDED')
    await db.backer.create({ data: { caseId: c.id, kind: 'BACKER' } })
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
    expect(ledger).toMatchObject({
      grossRaisedPaise: 1_400_000,
      feesPaise: 70_000,
      netRaisedPaise: 1_330_000,
      refundedPaise: 200_000,
      sweptToFundPaise: 50_000,
      disbursedPaise: 100_000,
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
