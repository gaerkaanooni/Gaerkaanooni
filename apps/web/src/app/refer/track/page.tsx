import type { Metadata } from 'next'
import Link from 'next/link'
import TrackReferral from '@/components/TrackReferral'

export const metadata: Metadata = {
  title: 'Track a referral — Gaerkaanooni',
  description:
    'Follow the referral you filed — by docket number alone. No account, no personal data; the number tracks the matter, not the person.',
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
      <p className="detail-category reveal">Referrals · progress desk</p>
      <h1 className="reveal d1">Where the matter stands</h1>
      <p className="lede reveal d2">
        You brought someone&apos;s matter to us. Enter the docket number you were given when you filed it, and this
        page will show how far it has travelled — received, reached out, assisted.
      </p>
      <div className="reveal d3">
        <TrackReferral initialCode={initialCode} />
      </div>
      <p className="muted reveal d4" style={{ marginTop: 22, fontSize: '0.9rem' }}>
        Lost the number? It was shown when your referral was filed.{' '}
        <Link href="/submit?for=other">File another referral</Link> if the matter never reached us.
      </p>
    </main>
  )
}
