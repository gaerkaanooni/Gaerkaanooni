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
  if (summary.refundFailures > 0 || summary.errors.length > 0) {
    console.error(
      `settlement run failed: ${summary.refundFailures} refund failure(s), ${summary.errors.length} case error(s)`,
    )
    return NextResponse.json(summary, { status: 500 })
  }
  return NextResponse.json(summary)
}
