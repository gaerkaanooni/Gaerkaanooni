import Link from 'next/link'
import { getBackerDocket, prisma } from '@pil/db'
import { categoryLabel, type CategoryName } from '@pil/domain'
import { formatRupees } from '@/lib/money'
import { getPublicUser } from '@/lib/public-auth'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'My docket — Gaerkaanooni',
  description:
    'Your pledges on the audited record — what was escrowed, what reached the case, and what was refunded.',
}

const STAGE_LABEL = (s: string) => s.replace(/_/g, ' ')

const PLEDGE_STAMPS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'IN ESCROW', cls: 'stamp-warn' },
  CAPTURED: { label: 'CAPTURED', cls: 'stamp-good' },
  REFUNDED: { label: 'REFUNDED', cls: 'stamp-mute' },
}

const fmtDate = (d: Date) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(d)

export default async function MyDocketPage() {
  const user = await getPublicUser()

  if (!user) {
    return (
      <main className="narrow">
        <p className="detail-category reveal">The ledger · your record</p>
        <h1 className="reveal d1">Your commitments, on the record</h1>
        <p className="lede reveal d2">
          Every pledge made while signed in lives on a ledger you can read: escrowed until the goal is met,
          captured on success, refunded in full on a miss. Sign in and your pledges and followed cases appear here —
          with the same audited fee split shown on every receipt.
        </p>
        <div className="cta-row reveal d3">
          <Link href="/login" className="button">
            Sign in to open your docket
          </Link>
          <Link href="/campaigns" className="button ghost">
            Browse the docket
          </Link>
        </div>
        <p className="muted reveal d4" style={{ marginTop: 14, fontSize: '0.9rem', maxWidth: 560 }}>
          Pledges made without signing in are still recorded — the matter counts them either way — but they cannot be
          attached to a personal docket.
        </p>
      </main>
    )
  }

  const docket = await getBackerDocket(prisma, { userId: user.id })
  const { pledges, followed } = docket

  return (
    <main>
      <p className="detail-category">The ledger · {user.email ?? user.name}</p>
      <div className="detail-file">
        <h1>Your commitments, on the record</h1>
        <p className="summary" style={{ marginTop: 10 }}>
          Pledges signed in here carry the same audited split as every other rupee on this platform — 5% keeps the
          lights on, 95% reaches the case. If a goal is missed, the ledger says so, and so does your refund.
        </p>
        <dl className="kpi-strip">
          <div className="kpi">
            <dt>Pledged</dt>
            <dd>{formatRupees(docket.pledgesTotalPaise)}</dd>
          </div>
          <div className="kpi">
            <dt>Reached the case</dt>
            <dd>{formatRupees(docket.netToCasesTotalPaise)}</dd>
          </div>
          <div className="kpi">
            <dt>Pledges</dt>
            <dd>{pledges.length}</dd>
          </div>
          <div className="kpi">
            <dt>Following</dt>
            <dd>{followed.length}</dd>
          </div>
        </dl>
      </div>

      <section aria-labelledby="pledges-heading">
        <h2 id="pledges-heading" className="section-heading">
          Pledges
        </h2>
        {pledges.length === 0 ? (
          <div className="docket-empty">
            <p className="kicker">Nothing on your ledger yet</p>
            <h3>Your first pledge lands here</h3>
            <p>
              When you back a case, this page holds its receipt — amount, fee split, and its standing on the audited
              ledger — until the matter is resolved.
            </p>
            <div className="cta-row">
              <Link href="/campaigns" className="button">
                Find a matter
              </Link>
            </div>
          </div>
        ) : (
          <ul className="pledge-list">
            {pledges.map((p, i) => (
              <li key={p.id} className={`pledge reveal ${i % 3 === 0 ? 'd1' : i % 3 === 1 ? 'd2' : 'd3'}`}>
                <span className={`pledge-stamp ${PLEDGE_STAMPS[p.status]?.cls ?? ''}`} aria-hidden="true">
                  {PLEDGE_STAMPS[p.status]?.label ?? STAGE_LABEL(p.status)}
                </span>
                <p className="case-no">
                  <span>pledge · {fmtDate(p.createdAt)}</span>
                  <span className={`stage stage-${p.caseStage.toLowerCase()}`}>{STAGE_LABEL(p.caseStage)}</span>
                </p>
                {p.caseIsPublic ? (
                  <Link href={`/campaigns/${p.caseId}`}>
                    <h3>{p.caseTitle}</h3>
                  </Link>
                ) : (
                  <h3>{p.caseTitle}</h3>
                )}
                <p className="muted" style={{ marginTop: '4px' }}>
                  {categoryLabel(p.caseCategory as CategoryName)}
                  {p.caseRegion ? ` · ${p.caseRegion}` : ''} ·{' '}
                  {formatRupees(p.caseRaisedPaise)} raised of {formatRupees(p.caseGoalPaise)} goal
                </p>
                <div className="receipt no-side-margin">
                  <div className="receipt-row">
                    <span>Pledge</span>
                    <strong>{formatRupees(p.grossAmountPaise)}</strong>
                  </div>
                  <div className="receipt-row">
                    <span>Platform fee (5%)</span>
                    <span>− {formatRupees(p.totalFeePaise)}</span>
                  </div>
                  <div className="receipt-row net">
                    <span>Reaches the case</span>
                    <strong>{formatRupees(p.netToCasePaise)}</strong>
                  </div>
                </div>
                <p className="receipt-note">
                  {p.status === 'PENDING' &&
                    'Held in escrow — you are charged only if the matter reaches its goal. A miss means a full refund.'}
                  {p.status === 'CAPTURED' &&
                    'The goal was reached. Your net contribution is on the case ledger, exactly as shown.'}
                  {p.status === 'REFUNDED' &&
                    'This matter did not reach its goal. Your full pledge was returned; nothing held back.'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="follows-heading" style={{ marginTop: 34 }}>
        <h2 id="follows-heading" className="section-heading">
          Cases you follow
        </h2>
        {followed.length === 0 ? (
          <p className="muted" style={{ maxWidth: 560 }}>
            Follow a case without pledging and track it here — every stage change, from filing to judgment.
          </p>
        ) : (
          <ul className="follow-list">
            {followed.map((f, i) => (
              <li key={f.id} className={`follow-row reveal ${i % 3 === 0 ? 'd1' : i % 3 === 1 ? 'd2' : 'd3'}`}>
                <span className={`stage stage-${f.stage.toLowerCase()}`}>{STAGE_LABEL(f.stage)}</span>
                {f.isPublic ? (
                  <Link href={`/campaigns/${f.id}`}>{f.title}</Link>
                ) : (
                  <span>{f.title}</span>
                )}
                <span className="muted">
                  {categoryLabel(f.category as CategoryName)}
                  {f.region ? ` · ${f.region}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
