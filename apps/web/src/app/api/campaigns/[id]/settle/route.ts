import { NextResponse } from 'next/server'
import { prisma, runDeadlineSettlement } from '@pil/db'
import { DomainError } from '@pil/domain'
import { paymentsMode, refundGateway } from '@/lib/payments'
import { requireRole } from '@/lib/requireRole'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(_request: Request, { params }: RouteContext) {
  const guard = await requireRole('case.refund')
  if (guard.denied) return guard.response

  try {
    const { id } = await params
    if (paymentsMode() === 'disabled') {
      return NextResponse.json({ error: 'Payments are not configured, so nothing can be settled.' }, { status: 400 })
    }
    const summary = await runDeadlineSettlement(prisma, {
      caseId: id,
      actorId: guard.session?.userId ?? 'staff',
      gateway: refundGateway(),
    })
    return NextResponse.json(summary)
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
