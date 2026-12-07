import { NextResponse } from 'next/server'
import { getCaseLedger, prisma, recordDisbursement } from '@pil/db'
import { DomainError, toPaise } from '@pil/domain'
import { requireRole } from '@/lib/requireRole'

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: RouteContext) {
  const guard = await requireRole('finance.view')
  if (guard.denied) return guard.response

  const { id } = await params
  const ledger = await getCaseLedger(prisma, id)
  if (!ledger) return NextResponse.json({ error: 'Case not found' }, { status: 404 })
  const payees = await prisma.disbursement.findMany({ where: { caseId: id }, select: { id: true, payee: true } })
  const payeeById = new Map(payees.map((p) => [p.id, p.payee]))
  return NextResponse.json({
    ...ledger,
    disbursements: ledger.disbursements.map((d) => ({ ...d, payee: payeeById.get(d.id) ?? null })),
  })
}

export async function POST(request: Request, { params }: RouteContext) {
  const guard = await requireRole('case.disburse')
  if (guard.denied) return guard.response

  try {
    const { id } = await params
    const body = await request.json()
    const row = await recordDisbursement(prisma, {
      caseId: id,
      actorId: guard.session?.userId ?? 'staff',
      actorRole: guard.role ?? 'ADMIN',
      category: body?.category,
      amountPaise: toPaise(String(body?.amountRupees ?? '')),
      payee: body?.payee,
      note: body?.note,
    })
    return NextResponse.json({ ok: true, id: row.id, amountPaise: row.amountPaise })
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
