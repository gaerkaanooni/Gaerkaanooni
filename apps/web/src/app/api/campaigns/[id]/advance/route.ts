import { NextResponse } from 'next/server'
import { assignCounsel, markFiled, markInProgress, markResolved, prisma } from '@pil/db'
import { DomainError } from '@pil/domain'
import { requireRole } from '@/lib/requireRole'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: RouteContext) {
  const guard = await requireRole('case.advance')
  if (guard.denied) return guard.response

  try {
    const { id } = await params
    const body = await request.json()
    const actorId = guard.session?.userId ?? 'staff'
    let updated
    switch (body?.to) {
      case 'ASSIGNED':
        updated = await assignCounsel(prisma, { caseId: id, actorId })
        break
      case 'FILED': {
        let filedAt: Date | undefined
        if (body.filedAt) {
          filedAt = new Date(body.filedAt)
          if (Number.isNaN(filedAt.getTime())) throw new DomainError('filedAt is not a valid date')
        }
        updated = await markFiled(prisma, {
          caseId: id,
          actorId,
          courtName: body.courtName,
          filingRef: body.filingRef,
          filedAt,
        })
        break
      }
      case 'IN_PROGRESS':
        updated = await markInProgress(prisma, { caseId: id, actorId, note: body.note })
        break
      case 'RESOLVED':
        updated = await markResolved(prisma, { caseId: id, actorId, outcomeSummary: body.outcomeSummary })
        break
      default:
        return NextResponse.json({ error: 'Unknown target stage' }, { status: 400 })
    }
    return NextResponse.json({ ok: true, id: updated.id, stage: updated.stage })
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
