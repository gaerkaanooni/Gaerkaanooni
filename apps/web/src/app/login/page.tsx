import Link from 'next/link'
import LoginGate from '@/components/LoginGate'

export const metadata = {
  title: 'Sign in',
}

const AUTH_ERRORS: Record<string, string> = {
  link: 'That link could not sign you in. It works once, for a short time, and only in the browser where you asked for it. Enter the 6-digit code from the same email, or send a new one.',
  google: 'Google sign-in did not finish. Please try again.',
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ auth_error?: string }> }) {
  const { auth_error: authError } = await searchParams
  const notice = authError ? (AUTH_ERRORS[authError] ?? AUTH_ERRORS.google) : null
  return (
    <main className="narrow">
      <p className="detail-category reveal">Sign in</p>
      <h1>Sign in</h1>
      <p className="lede">
        We email you a 6-digit code. There is no password to remember. Signing in lets you back matters and keep a
        record of every pledge.
      </p>
      {notice && (
        <p role="alert" className="gate-error">
          {notice}
        </p>
      )}
      <LoginGate />
      <p className="login-note">
        You do not need an account to <Link href="/submit">bring a matter</Link> or to{' '}
        <Link href="/response">ask for urgent help</Link>.
      </p>
    </main>
  )
}
