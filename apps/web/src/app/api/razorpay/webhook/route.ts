import { NextResponse } from 'next/server'
import { captureContribution, markRefundFailed, prisma } from '@pil/db'
import { DomainError } from '@pil/domain'
import { verifyWebhookSignature } from '@/lib/payments'

interface PaymentEntity {
  id?: string
  order_id?: string | null
  amount?: number
  fee?: number | null
}

interface RazorpayWebhook {
  event: string
  payload?: {
    payment?: { entity?: PaymentEntity }
    refund?: { entity?: { id?: string; payment_id?: string; amount?: number } }
  }
}

async function processEvent(event: RazorpayWebhook): Promise<void> {
  if (event.event === 'payment.captured') {
    const entity = event.payload?.payment?.entity
    const orderId = entity?.order_id
    if (!entity || !orderId) return
    const contrib = await prisma.contribution.findFirst({ where: { razorpayOrderId: orderId } })
    if (!contrib) {
      await prisma.auditLog.create({
        data: {
          action: 'payment.unmatched',
          reason: 'Webhook payment has no matching pledge; nothing captured',
          amountPaise: entity.amount ?? null,
          meta: { paymentId: entity.id ?? null, orderId },
        },
      })
      return
    }
    if (entity.amount !== contrib.grossAmountPaise) {
      await prisma.auditLog.create({
        data: {
          action: 'payment.amount-mismatch',
          caseId: contrib.caseId,
          amountPaise: contrib.grossAmountPaise,
          reason: 'Webhook payment amount differs from the pledge amount; not captured',
          meta: { paymentId: entity.id ?? null, reportedAmountPaise: entity.amount ?? null },
        },
      })
      return
    }
    await captureContribution(prisma, {
      contributionId: contrib.id,
      gatewayFeePaise: entity.fee ?? 0,
      razorpayPaymentId: entity.id ?? null,
    })
    return
  }

  if (event.event === 'refund.processed' || event.event === 'refund.failed') {
    const refund = event.payload?.refund?.entity
    if (!refund?.payment_id) return
    const contrib = await prisma.contribution.findUnique({ where: { razorpayPaymentId: refund.payment_id } })
    if (!contrib) return
    const processed = event.event === 'refund.processed'
    if (!processed) {
      await markRefundFailed(prisma, {
        razorpayRefundId: refund.id ?? null,
        razorpayPaymentId: refund.payment_id,
        reason: 'Gateway reports the refund as failed',
      })
    }
    await prisma.auditLog.create({
      data: {
        action: processed ? 'refund.gateway-processed' : 'refund.gateway-failed',
        caseId: contrib.caseId,
        amountPaise: refund.amount ?? null,
        reason: processed ? 'Gateway reports the refund as processed' : 'Gateway reports the refund as failed',
        meta: { refundId: refund.id ?? null, paymentId: refund.payment_id, contributionId: contrib.id },
      },
    })
  }
}

export async function POST(request: Request) {
  const rawBody = await request.text()
  const signature = request.headers.get('x-razorpay-signature')
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET

  if (!secret) {
    return NextResponse.json({ error: 'Webhook is not configured' }, { status: 400 })
  }
  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }
  if (!verifyWebhookSignature({ body: rawBody, signature, secret })) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  let event: RazorpayWebhook
  try {
    event = JSON.parse(rawBody) as RazorpayWebhook
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  const eventId = request.headers.get('x-razorpay-event-id')
  if (eventId) {
    try {
      await prisma.webhookEvent.create({ data: { id: eventId, type: event.event } })
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        return NextResponse.json({ ok: true, duplicate: true })
      }
      throw err
    }
  }

  try {
    await processEvent(event)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (eventId) {
      try {
        await prisma.webhookEvent.delete({ where: { id: eventId } })
      } catch (cleanupErr) {
        // Without the delete a gateway retry would be treated as a duplicate and skipped.
        console.error(`Webhook ${eventId} failed and its dedupe row could not be removed`, cleanupErr, err)
        return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
      }
    }
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
