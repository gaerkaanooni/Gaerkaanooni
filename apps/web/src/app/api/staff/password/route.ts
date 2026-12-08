import { NextResponse } from 'next/server'
import { DomainError } from '@pil/domain'
import { changeStaffPassword, getStaffSession } from '@/lib/auth-session'
import { parseJsonBody } from '@/lib/http'
import { guardRateLimit } from '@/lib/rateLimit'

/** A signed-in staff member changes their own password. The current password is always required. */
export async function POST(request: Request) {
  const tooMany = guardRateLimit({ request, discriminator: 'staffpassword', limit: 5, windowMs: 60_000 })
  if (tooMany) return tooMany

  const session = await getStaffSession()
  if (!session || session.role === 'PUBLIC' || session.role === 'BACKER') {
    return NextResponse.json({ error: 'Sign in as staff first' }, { status: 401 })
  }

  const parsed = await parseJsonBody(request)
  if (!parsed.ok) return parsed.response
  // Passwords are taken verbatim: trimming would silently change what the person typed.
  const currentPassword = typeof parsed.body.currentPassword === 'string' ? parsed.body.currentPassword : ''
  const newPassword = typeof parsed.body.newPassword === 'string' ? parsed.body.newPassword : ''
  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: 'Enter your current password and a new one' }, { status: 400 })
  }

  try {
    await changeStaffPassword(session, currentPassword, newPassword)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message }, { status: 400 })
    console.error('staff password change failed', err instanceof Error ? err.message : 'unknown error')
    return NextResponse.json({ error: 'Could not change the password. Try again.' }, { status: 500 })
  }
}
