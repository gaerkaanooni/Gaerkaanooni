import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { DomainError, InvalidTransitionError } from '@pil/domain'
import { getTestDb, resetDb } from '@pil/testkit'
import { publishCampaign, screenCase, submitCampaign, summarizeText } from '../src/services/case-flows'
import { getMatterProgressByTrackingCode } from '../src/repositories/case'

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

const validSubmission = {
  entryType: 'funded' as const,
  title: 'Yamuna pollution',
  summary: 'Untreated industrial discharge affecting downstream communities.',
  category: 'ENVIRONMENT',
  region: 'Delhi',
  goalAmountPaise: 500_000,
  deadlineAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  track: 'CAMPAIGN' as const,
  whatHappened: 'Continuous discharge for 18 months.',
  applicantName: 'Asha Rao',
  contact: 'asha@example.com',
}

async function createAndScreenApproved() {
  const c = await submitCampaign(db, validSubmission)
  await screenCase(db, {
    caseId: c.id,
    decidedBy: 'lawyer_1',
    isEligible: true,
    reason: 'Falls within public interest litigation scope.',
  })
  return c
}

describe('submitCampaign', () => {
  it('creates a case, its submission, and an audit trail', async () => {
    const c = await submitCampaign(db, validSubmission)

    expect(c.stage).toBe('SUBMITTED')
    const auditCount = await db.auditLog.count({ where: { action: 'submission.created' } })
    expect(auditCount).toBe(1)
  })

  it('rejects a missing required field', async () => {
    await expect(submitCampaign(db, { ...validSubmission, title: '  ' })).rejects.toThrow(DomainError)
    await expect(submitCampaign(db, { ...validSubmission, whatHappened: '' })).rejects.toThrow(DomainError)
  })

  it('accepts the minimal plain-language payload and derives the rest', async () => {
    const story = 'Our landlord locked the house and put our things outside. '.repeat(6).trim()
    const c = await submitCampaign(db, {
      whatHappened: story,
      where: 'Dwarka, Delhi',
      affects: 'MANY',
      category: 'HOUSING',
      urgent: true,
      applicantName: 'Asha',
      contact: '9876543210',
      isAnonymous: true,
    })

    expect(c.title).toBe('Matter from Dwarka, Delhi')
    expect(c.summary.length).toBeLessThanOrEqual(160)
    expect(story.startsWith(c.summary.replace(/…$/, ''))).toBe(true)
    expect(c.goalAmountPaise).toBe(0)
    expect(c.trackingCode).toMatch(/^GAER-[A-Z0-9]{4}-[A-Z0-9]{4}$/)

    const sub = await db.submission.findUniqueOrThrow({ where: { caseId: c.id } })
    expect(sub).toMatchObject({
      whatHappened: story,
      where: 'Dwarka, Delhi',
      applicantName: 'Asha',
      contact: '9876543210',
      isAnonymous: true,
      trackingCode: c.trackingCode,
      track: 'CAMPAIGN',
    })
    const audit = await db.auditLog.findFirstOrThrow({ where: { action: 'submission.created', caseId: c.id } })
    expect(audit.meta).toEqual({ affects: 'MANY', urgent: true })
  })

  it('issues a different reference number to each submission', async () => {
    const a = await submitCampaign(db, validSubmission)
    const b = await submitCampaign(db, validSubmission)
    expect(a.trackingCode).not.toBe(b.trackingCode)
  })

  it('needs a title or a place to name the matter', async () => {
    await expect(
      submitCampaign(db, { whatHappened: 'Something happened to us.', category: 'OTHER' }),
    ).rejects.toThrow(/title is required/)
  })

  it('rejects an unknown affects value', async () => {
    await expect(
      submitCampaign(db, { ...validSubmission, affects: 'EVERYONE' as never }),
    ).rejects.toThrow(DomainError)
  })

  it('rejects a non-positive goal', async () => {
    await expect(submitCampaign(db, { ...validSubmission, goalAmountPaise: 0 })).rejects.toThrow(DomainError)
    await expect(submitCampaign(db, { ...validSubmission, goalAmountPaise: -100 })).rejects.toThrow(DomainError)
  })
})

describe('screenCase', () => {
  it('approves an eligible submission and records the decision', async () => {
    const c = await submitCampaign(db, validSubmission)
    await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'Eligible.' })

    const fetched = await db.case.findUnique({ where: { id: c.id }, include: { screening: true } })
    expect(fetched?.stage).toBe('APPROVED')
    expect(fetched?.screening?.isEligible).toBe(true)
    expect(fetched?.screening?.decidedBy).toBe('lawyer_1')
    expect(await db.auditLog.count({ where: { action: 'case.screened' } })).toBe(1)
  })

  it('rejects an ineligible submission with a reason', async () => {
    const c = await submitCampaign(db, validSubmission)
    await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: false, reason: 'Not a legal matter.' })

    const fetched = await db.case.findUnique({ where: { id: c.id } })
    expect(fetched?.stage).toBe('REJECTED')
  })

  it('requires a reason when rejecting', async () => {
    const c = await submitCampaign(db, validSubmission)
    await expect(screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: false, reason: '' })).rejects.toThrow(
      DomainError,
    )
  })

  it('refuses to screen a case that has already left submission', async () => {
    const c = await createAndScreenApproved()
    await expect(
      screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'again' }),
    ).rejects.toThrow(InvalidTransitionError)
  })
})

describe('publishCampaign', () => {
  it('launches an approved campaign with a deadline', async () => {
    const c = await createAndScreenApproved()
    const published = await publishCampaign(db, { caseId: c.id, actorId: 'intern_1' })

    expect(published.stage).toBe('LIVE')
    expect(published.publishedAt).toBeTruthy()
    expect(published.activeSinceAt).toBeTruthy()
    expect(await db.auditLog.count({ where: { action: 'case.launched' } })).toBe(1)
  })

  it('requires a deadline at launch', async () => {
    const c = await submitCampaign(db, { ...validSubmission, deadlineAt: null })
    await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'ok' })

    await expect(publishCampaign(db, { caseId: c.id, actorId: 'intern_1' })).rejects.toThrow(DomainError)
  })

  it('applies the public page fields in the same update', async () => {
    const c = await submitCampaign(db, { whatHappened: 'Our homes will be demolished on Friday.', where: 'Delhi', category: 'OTHER' })
    await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'Claim exists.' })
    const published = await publishCampaign(db, {
      caseId: c.id,
      actorId: 'staff_1',
      deadlineAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      title: 'Stop the demolition',
      summary: 'Fifty homes face demolition without notice.',
      description: 'Full public story.',
      category: 'HOUSING',
      region: 'Delhi',
      goalAmountPaise: 250_000,
    })
    expect(published).toMatchObject({
      stage: 'LIVE',
      title: 'Stop the demolition',
      summary: 'Fifty homes face demolition without notice.',
      description: 'Full public story.',
      category: 'HOUSING',
      region: 'Delhi',
      goalAmountPaise: 250_000,
    })
  })

  it('refuses to publish while the goal is not set', async () => {
    const c = await submitCampaign(db, { whatHappened: 'Our homes will be demolished on Friday.', where: 'Delhi', category: 'OTHER' })
    await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'Claim exists.' })
    await expect(
      publishCampaign(db, { caseId: c.id, deadlineAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }),
    ).rejects.toThrow('Set a funding goal before publishing')
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).stage).toBe('APPROVED')
  })

  it('validates the public page fields', async () => {
    const c = await createAndScreenApproved()
    await expect(publishCampaign(db, { caseId: c.id, title: 'x'.repeat(91) })).rejects.toThrow(DomainError)
    await expect(publishCampaign(db, { caseId: c.id, summary: '  ' })).rejects.toThrow(DomainError)
    await expect(publishCampaign(db, { caseId: c.id, category: 'NOPE' })).rejects.toThrow(DomainError)
    await expect(publishCampaign(db, { caseId: c.id, goalAmountPaise: 500 })).rejects.toThrow(DomainError)
  })

  it('rejects launching a case that has not been approved', async () => {
    const c = await submitCampaign(db, validSubmission)
    await expect(publishCampaign(db, { caseId: c.id, actorId: 'intern_1' })).rejects.toThrow(InvalidTransitionError)
  })
})

describe('summarizeText', () => {
  it('cuts at a word boundary within the limit', () => {
    const out = summarizeText('word '.repeat(60), 160)
    expect(out.length).toBeLessThanOrEqual(160)
    expect(out.endsWith('…')).toBe(true)
    expect(out.replace('…', '')).toMatch(/word$/)
  })
  it('returns short text unchanged', () => {
    expect(summarizeText('  Short   text ')).toBe('Short text')
  })
})

describe('getMatterProgressByTrackingCode', () => {
  it('returns progress only, and the public id only once listed', async () => {
    const c = await submitCampaign(db, validSubmission)
    const early = await getMatterProgressByTrackingCode(db, c.trackingCode)
    expect(Object.keys(early!).sort()).toEqual(['createdAt', 'publicId', 'status'])
    expect(early).toMatchObject({ status: 'RECEIVED', publicId: null })

    await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: true, reason: 'ok' })
    expect((await getMatterProgressByTrackingCode(db, c.trackingCode))?.status).toBe('ACCEPTED')

    await publishCampaign(db, { caseId: c.id, actorId: 'staff_1' })
    expect(await getMatterProgressByTrackingCode(db, c.trackingCode)).toMatchObject({ status: 'LISTED', publicId: c.id })
  })

  it('reports a rejected matter as not taken and finds nothing for an unknown code', async () => {
    const c = await submitCampaign(db, validSubmission)
    await screenCase(db, { caseId: c.id, decidedBy: 'lawyer_1', isEligible: false, reason: 'No claim.' })
    expect(await getMatterProgressByTrackingCode(db, c.trackingCode)).toMatchObject({ status: 'NOT_TAKEN', publicId: null })
    expect(await getMatterProgressByTrackingCode(db, 'GAER-AAAA-AAAA')).toBeNull()
  })
})
