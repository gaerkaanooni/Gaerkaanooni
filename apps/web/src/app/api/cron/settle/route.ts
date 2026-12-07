import { NextResponse } from 'next/server'
import { prisma, runDeadlineSettlement } from '@pil/db'
import { paymentsMode, refundGateway } from '@/lib/payments'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (paymentsMode() === 'disabled') {
    return NextResponse.json({ skipped: true })
  }
  const summary = await runDeadlineSettlement(prisma, { actorId: 'system', gateway: refundGateway() })
  return NextResponse.json(summary)
}
