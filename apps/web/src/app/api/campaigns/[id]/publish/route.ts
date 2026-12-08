import { NextResponse } from 'next/server'
import { prisma, publishCampaign } from '@pil/db'
import { DomainError, toPaise } from '@pil/domain'
import { requireRole } from '@/lib/requireRole'
import { badRequest, parseJsonBody } from '@/lib/http'

type RouteContext = { params: Promise<{ id: string }> }

const MIN_LEAD_DAYS = 7

const optionalString = (v: unknown) => (typeof v === 'string' ? v : undefined)

export async function POST(request: Request, { params }: RouteContext) {
  const guard = await requireRole('case.publish')
  if (guard.denied) return guard.response

  const parsed = await parseJsonBody(request)
  if (!parsed.ok) return parsed.response
  const b = parsed.body

  try {
    const { id } = await params

    let deadlineAt: Date | undefined
    if (b.deadlineAt != null && b.deadlineAt !== '') {
      deadlineAt = new Date(String(b.deadlineAt))
      if (Number.isNaN(deadlineAt.getTime())) return badRequest('deadlineAt is not a valid date')
      if (deadlineAt.getTime() < Date.now() + MIN_LEAD_DAYS * 24 * 60 * 60 * 1000) {
        return badRequest(`The deadline must be at least ${MIN_LEAD_DAYS} days away`)
      }
    }

    let goalAmountPaise: number | undefined
    if (b.goalRupees != null && b.goalRupees !== '') {
      goalAmountPaise = toPaise(String(b.goalRupees))
    } else if (typeof b.goalAmountPaise === 'number') {
      goalAmountPaise = b.goalAmountPaise
    }

    const published = await publishCampaign(prisma, {
      caseId: id,
      actorId: guard.session?.userId ?? null,
      deadlineAt,
      title: optionalString(b.title),
      summary: optionalString(b.summary),
      description: optionalString(b.description),
      category: optionalString(b.category),
      region: optionalString(b.region),
      goalAmountPaise,
    })
    return NextResponse.json({ ok: true, id: published.id, stage: published.stage })
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
