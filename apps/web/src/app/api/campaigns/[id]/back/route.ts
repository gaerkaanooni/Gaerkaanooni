import { NextResponse } from 'next/server'
import { backCase, prisma } from '@pil/db'
import { DomainError } from '@pil/domain'
import { createPaymentOrder, paymentsMode } from '@/lib/payments'
import { getPublicUser } from '@/lib/public-auth'
import { guardRateLimit } from '@/lib/rateLimit'

type RouteContext = { params: Promise<{ id: string }> }

const MIN_PLEDGE_PAISE = 100_00
const MAX_PLEDGE_PAISE = 5_00_000_00

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const mode = paymentsMode()
    if (mode === 'disabled') {
      return NextResponse.json({ error: 'Pledging is not open yet.' }, { status: 503 })
    }
    const limited = guardRateLimit({ request, discriminator: 'back', limit: 10 })
    if (limited) return limited

    const { id } = await params
    const body = await request.json()
    const gross = body.grossAmountPaise
    if (!Number.isInteger(gross) || gross < MIN_PLEDGE_PAISE || gross > MAX_PLEDGE_PAISE) {
      return NextResponse.json({ error: 'Pledges must be between ₹100 and ₹5,00,000.' }, { status: 400 })
    }
    // Pledges made while signed in are attributed to the citizen, so the
    // backer's docket (/my) can hold the audited record of each pledge.
    const user = await getPublicUser()
    const contrib = await backCase(prisma, {
      caseId: id,
      backerId: user?.id ?? 'anonymous',
      grossAmountPaise: gross,
      gatewayFeePaise: 0,
    })

    let razorpayOrderId: string | null = null
    if (mode === 'live') {
      const order = await createPaymentOrder({ amountPaise: contrib.grossAmountPaise, receipt: `contrib_${contrib.id}` })
      razorpayOrderId = order.id
      await prisma.contribution.update({ where: { id: contrib.id }, data: { razorpayOrderId } })
    }

    return NextResponse.json(
      {
        id: contrib.id,
        status: contrib.status,
        razorpayOrderId,
        amountPaise: contrib.grossAmountPaise,
        currency: 'INR',
        razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? null,
      },
      { status: 201 },
    )
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
