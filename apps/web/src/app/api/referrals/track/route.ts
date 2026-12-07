import { NextResponse } from 'next/server'
import { getByTrackingCode, normalizeReferralTrackingCode, prisma } from '@pil/db'
import { clientIp, rateLimit } from '@/lib/rateLimit'

/**
 * Public referral-progress check by docket number. No auth, strictly
 * read-only, and the response is the only data this route can leak: triage
 * status plus the moment it was filed. Never the person's name, matter or
 * contact — that is the privacy contract of referral tracking.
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
  if (!row) return NextResponse.json({ found: false })

  return NextResponse.json({ found: true, status: row.status, createdAt: row.createdAt.toISOString() })
}
