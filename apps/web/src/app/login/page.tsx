import LoginGate from '@/components/LoginGate'

export const metadata = {
  title: 'Sign in',
}

export default function LoginPage() {
  return (
    <main className="narrow">
      <p className="detail-category reveal">Citizen access · email OTP / Google</p>
      <h1>Sign in</h1>
      <p className="lede">
        Signing in lets you back matters, follow them, and keep a record of every pledge. Free, under a minute, and your details are never sold.
      </p>
      <LoginGate />
    </main>
  )
}
