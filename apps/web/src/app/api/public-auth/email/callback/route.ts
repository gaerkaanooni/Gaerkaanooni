import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase/env'

/**
 * Return address for the link in the sign-in email.
 *
 * The email carries a 6-digit code and a link. The link passes through Supabase
 * and arrives here with `?code=...`, which is exchanged for a session. The
 * exchange only succeeds in the browser that asked for the email (it holds the
 * matching verifier cookie), so a link opened elsewhere is sent to `/login`
 * with a note to use the code instead.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const origin = url.origin
  const failed = new URL('/login', origin)
  failed.searchParams.set('auth_error', 'link')

  const code = url.searchParams.get('code')
  if (!isSupabaseConfigured() || !code) return NextResponse.redirect(failed)

  try {
    const { exchangeGoogleCode } = await import('@/lib/supabase/auth')
    const user = await exchangeGoogleCode(code)
    if (!user) return NextResponse.redirect(failed)
  } catch (err) {
    console.error('email link sign-in failed:', err)
    return NextResponse.redirect(failed)
  }
  return NextResponse.redirect(new URL('/', origin))
}
