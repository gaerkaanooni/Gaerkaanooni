import Link from 'next/link'
import LoginGate from '@/components/LoginGate'

export const metadata = {
  title: 'Sign in',
}

export default function LoginPage() {
  return (
    <main className="narrow">
      <p className="detail-category reveal">Sign in</p>
      <h1>Sign in</h1>
      <p className="lede">
        We email you a 6-digit code. There is no password to remember. Signing in lets you back matters and keep a
        record of every pledge.
      </p>
      <LoginGate />
      <p className="login-note">
        You do not need an account to <Link href="/submit">bring a matter</Link> or to{' '}
        <Link href="/response">ask for urgent help</Link>.
      </p>
    </main>
  )
}
