import type { Metadata } from 'next'
import Link from 'next/link'
import TrackReferral from '@/components/TrackReferral'

export const metadata: Metadata = {
  title: 'Check progress',
  description:
    'Follow a matter or referral by reference number alone. No account, no personal data; the number shows progress, never names or details.',
}

export default async function ReferTrackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const raw = Array.isArray(params.code) ? params.code[0] : params.code
  const initialCode = raw ? String(raw).toUpperCase() : undefined

  return (
    <main className="narrow">
      <h1 className="reveal d1">Check progress</h1>
      <p className="lede reveal d2">
        Enter the reference number you were given. No account is needed. The number shows progress only, never names
        or details.
      </p>
      <div className="reveal d3">
        <TrackReferral initialCode={initialCode} autoCheck />
      </div>
      <p className="muted reveal d4" style={{ marginTop: 22, fontSize: '0.9rem' }}>
        Lost the number? It was shown when you sent the matter. If it never reached us,{' '}
        <Link href="/submit">bring the matter again</Link>.
      </p>
    </main>
  )
}
