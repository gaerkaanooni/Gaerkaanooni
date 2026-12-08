import { NextResponse } from 'next/server'
import { prisma, submitCampaign, type Affects } from '@pil/db'
import { DomainError } from '@pil/domain'
import { badRequest, bool, nullableStr, parseJsonBody, str } from '@/lib/http'
import { guardRateLimit } from '@/lib/rateLimit'
import { getStaffSession } from '@/lib/auth-session'

const AFFECTS = ['SELF', 'MANY', 'UNSURE'] as const
const looksLikeContact = (v: string) => v.includes('@') || v.replace(/\D/g, '').length >= 7

export async function POST(request: Request) {
  // Signed-in staff file matters on people's behalf and are not rate limited.
  if (!(await getStaffSession())) {
    const tooMany = guardRateLimit({ request, discriminator: 'bring-matter', limit: 6, windowMs: 60_000 })
    if (tooMany) return tooMany
  }

  const parsed = await parseJsonBody(request)
  if (!parsed.ok) return parsed.response
  const b = parsed.body

  const whatHappened = str(b.whatHappened)
  const title = nullableStr(b.title)
  const where = nullableStr(b.where)
  const contact = nullableStr(b.contact)
  const affects = b.affects == null ? null : (AFFECTS as readonly unknown[]).includes(b.affects) ? (b.affects as Affects) : undefined
  if (affects === undefined) return badRequest('affects must be SELF, MANY or UNSURE')
  if (whatHappened.length > 5000) return badRequest('What happened is too long (5000 characters at most)')

  // The "Bring a matter" form sends no title key: it must carry the plain-language answers.
  if (!('title' in b)) {
    if (whatHappened.length < 30) return badRequest('Please tell us a little more about what happened (at least 30 characters)')
    if (!where) return badRequest('Tell us where it happened')
    if (!contact || !looksLikeContact(contact)) return badRequest('Give a phone number or email so a lawyer can reach you')
  }

  const deadlineRaw = nullableStr(b.deadlineAt)
  const deadlineAt = deadlineRaw ? new Date(deadlineRaw) : null
  if (deadlineAt && Number.isNaN(deadlineAt.getTime())) return badRequest('deadlineAt is not a valid date')

  try {
    const c = await submitCampaign(prisma, {
      entryType: 'funded',
      track: 'CAMPAIGN',
      title,
      summary: nullableStr(b.summary),
      description: nullableStr(b.description),
      category: str(b.category) || 'OTHER',
      region: nullableStr(b.region) ?? where,
      goalAmountPaise: typeof b.goalAmountPaise === 'number' ? b.goalAmountPaise : null,
      deadlineAt,
      whatHappened,
      where,
      affects,
      urgent: bool(b.urgent),
      applicantName: nullableStr(b.applicantName),
      contact,
      isAnonymous: bool(b.isAnonymous),
    })
    return NextResponse.json({ id: c.id, stage: c.stage, trackingCode: c.trackingCode }, { status: 201 })
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}

export async function GET() {
  const cases = await prisma.case.findMany({
    where: { stage: 'LIVE' },
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { backers: true, contributions: true } },
    },
  })
  return NextResponse.json({
    campaigns: cases.map((c) => ({
      id: c.id,
      title: c.title,
      summary: c.summary,
      description: c.description,
      goalAmountPaise: c.goalAmountPaise,
      deadlineAt: c.deadlineAt,
      supporterCount: c._count.backers,
      contributionCount: c._count.contributions,
    })),
  })
}
