import { NextResponse } from 'next/server'
import {
  getByTrackingCode,
  getMatterProgressByTrackingCode,
  normalizeReferralTrackingCode,
  prisma,
} from '@pil/db'
import { clientIp, rateLimit } from '@/lib/rateLimit'

/**
 * Public progress check by reference number, for referrals and for submitted
 * matters. No auth, strictly read-only, and the response is the only data this
 * route can leak: a status word, when it was filed and (for a listed matter) the
 * public page id. Never the person's name, text, contact or region.
 *
 * Rate-limited: 20 looks per 10 minutes, per code AND per IP.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = normalizeReferralTrackingCode(searchParams.get('code') ?? '')
  if (!code) {
    return NextResponse.json({ found: false }, { status: 400 })
  }

  const ip = clientIp(request)
  if (
    !rateLimit({ key: `rl:ref-track:${ip}:${code}`, limit: 20, windowMs: 10 * 60_000 }) ||
    !rateLimit({ key: `rl:ref-track-any:${ip}`, limit: 40, windowMs: 10 * 60_000 })
  ) {
    return NextResponse.json({ error: 'Too many lookups. Please wait and try again.' }, { status: 429 })
  }

  const row = await getByTrackingCode(prisma, code)
  if (row) {
    return NextResponse.json({ kind: 'referral', found: true, status: row.status, createdAt: row.createdAt.toISOString() })
  }

  const matter = await getMatterProgressByTrackingCode(prisma, code)
  if (matter) {
    return NextResponse.json({
      kind: 'matter',
      status: matter.status,
      createdAt: matter.createdAt.toISOString(),
      publicId: matter.publicId,
    })
  }

  return NextResponse.json({ found: false })
}
