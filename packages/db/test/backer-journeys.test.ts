import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { getTestDb, resetDb } from '@pil/testkit'
import { publishCampaign, screenCase, submitCampaign } from '../src/services/case-flows'
import { backCase, captureContribution, followCase } from '../src/services/contributions'
import { getBackerDocket } from '../src/services/backer-docket'
import {
  createReferral,
  generateReferralTrackingCode,
  getByTrackingCode,
  normalizeReferralTrackingCode,
} from '../src/repositories/referrals'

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

async function liveCampaign(title = 'Yamuna pollution') {
  const c = await submitCampaign(db, {
    entryType: 'funded',
    title,
    summary: 'Untreated discharge.',
    category: 'ENVIRONMENT',
    region: 'Delhi',
    goalAmountPaise: 500_000,
    deadlineAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    track: 'CAMPAIGN',
    whatHappened: 'Ongoing discharge.',
    applicantName: 'Asha Rao',
    contact: 'asha@example.com',
  })
  await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'Eligible.' })
  await publishCampaign(db, { caseId: c.id, actorId: 'intern_1' })
  return c
}

describe('getBackerDocket', () => {
  it('attributes a signed-in pledge with its audited split', async () => {
    const c = await liveCampaign()
    const contrib = await backCase(db, {
      caseId: c.id,
      backerId: 'user_1',
      grossAmountPaise: 10_000,
      gatewayFeePaise: 0,
    })

    // An unpaid checkout is not a pledge: it stays off the docket until captured.
    expect((await getBackerDocket(db, { userId: 'user_1' })).pledges).toHaveLength(0)
    await captureContribution(db, { contributionId: contrib.id, gatewayFeePaise: 0 })

    const docket = await getBackerDocket(db, { userId: 'user_1' })

    expect(docket.pledges).toHaveLength(1)
    const p = docket.pledges[0]!
    expect(p.id).toBe(contrib.id)
    expect(p.status).toBe('CAPTURED')
    expect(p.grossAmountPaise).toBe(10_000)
    // 5% platform fee, inclusive — never on top.
    expect(p.totalFeePaise).toBe(500)
    expect(p.netToCasePaise).toBe(9_500)
    expect(p.caseTitle).toBe('Yamuna pollution')
    expect(p.caseStage).toBe('LIVE')
    expect(p.caseEntryType).toBe('FUNDED')
    expect(p.caseMatterNo).toBe((await db.case.findUniqueOrThrow({ where: { id: c.id } })).matterNo)
    expect(p.caseIsPublic).toBe(true)

    // Totals: pledged gross (not refunded) and captured net.
    expect(docket.pledgesTotalPaise).toBe(10_000)
    expect(docket.netToCasesTotalPaise).toBe(9_500)
  })

  it('never shows other citizens’ money or anonymous pledges', async () => {
    const c = await liveCampaign()
    await backCase(db, { caseId: c.id, backerId: 'user_1', grossAmountPaise: 5_000, gatewayFeePaise: 0 })
    await backCase(db, { caseId: c.id, backerId: 'anonymous', grossAmountPaise: 7_000, gatewayFeePaise: 0 })

    const stranger = await getBackerDocket(db, { userId: 'user_9' })
    expect(stranger.pledges).toHaveLength(0)
    expect(stranger.followed).toHaveLength(0)
    expect(stranger.pledgesTotalPaise).toBe(0)

    const anon = await getBackerDocket(db, { userId: 'anonymous' })
    expect(anon.pledges).toHaveLength(0)
  })

  it('lists followed cases separately from pledges', async () => {
    const c = await liveCampaign()
    await followCase(db, { caseId: c.id, userId: 'user_2' })

    const docket = await getBackerDocket(db, { userId: 'user_2' })
    expect(docket.followed).toHaveLength(1)
    expect(docket.followed[0]?.id).toBe(c.id)
    expect(docket.followed[0]?.stage).toBe('LIVE')
    expect(docket.followed[0]?.entryType).toBe('FUNDED')
    expect(docket.followed[0]?.matterNo).toBeGreaterThan(0)
    expect(docket.pledges).toHaveLength(0)
  })
})

describe('referral tracking codes', () => {
  it('generates GAER-XXXX-XXXX numbers from an unconfusable alphabet', () => {
    // Deterministic: random() pinned to 0 always yields the first letter.
    expect(generateReferralTrackingCode(() => 0)).toBe('GAER-AAAA-AAAA')
    for (let i = 0; i < 50; i += 1) {
      expect(generateReferralTrackingCode()).toMatch(/^GAER-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
      // No look-alike characters ever reach the number.
      expect(generateReferralTrackingCode()).not.toMatch(/[01OIL]/)
    }
  })

  it('normalizes sloppy typing but rejects malformed input', () => {
    expect(normalizeReferralTrackingCode('gaer-abcd-2345')).toBe('GAER-ABCD-2345')
    expect(normalizeReferralTrackingCode('GAER ABCD 2345')).toBe('GAER-ABCD-2345')
    expect(normalizeReferralTrackingCode('abcd2345')).toBe('')
    expect(normalizeReferralTrackingCode('XXXX-ABCD-2345')).toBe('')
    expect(normalizeReferralTrackingCode('')).toBe('')
  })

  it('issues a code at creation and resolves progress by code alone', async () => {
    const row = await createReferral(db, {
      referredFor: 'Anita',
      matter: 'Facing eviction without notice.',
      contactConsented: false,
    })
    expect(row.trackingCode).toMatch(/^GAER-[A-Z2-9]{4}-[A-Z2-9]{4}$/)

    const found = await getByTrackingCode(db, row.trackingCode!)
    expect(found).not.toBeNull()
    expect(found?.status).toBe('NEW')

    // Normalized re-entry of the same number finds the same referral.
    const sloppy = normalizeReferralTrackingCode(row.trackingCode!.toLowerCase())
    expect((await getByTrackingCode(db, sloppy))?.status).toBe('NEW')

    // A well-formed but unknown number finds nothing.
    expect(await getByTrackingCode(db, 'GAER-ZZZZ-ZZZZ')).toBeNull()
  })
})
