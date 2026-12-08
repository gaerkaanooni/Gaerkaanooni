'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { track } from '@/lib/analytics'

/**
 * Progress check for a referral or a submitted matter.
 *
 * The reference number is the whole interface: no account, no personal data, and
 * the response can only ever carry a status word plus when it was filed (and,
 * for a listed matter, the public page). That contract is what makes the number
 * safe to share aloud.
 */

type TrackStatus = 'NEW' | 'CONTACTED' | 'ASSISTED' | 'CLOSED'
type MatterStatus = 'RECEIVED' | 'REVIEWING' | 'ACCEPTED' | 'LISTED' | 'NOT_TAKEN'

interface TrackResult {
  code: string
  kind: 'referral' | 'matter' | 'unknown'
  status: string
  createdAt: string | null
  publicId: string | null
}

const MATTER_STEPS: { status: MatterStatus; no: string; title: string; body: string }[] = [
  { status: 'RECEIVED', no: '01', title: 'Received', body: 'We have your matter. A lawyer has not read it yet.' },
  {
    status: 'REVIEWING',
    no: '02',
    title: 'A lawyer is reviewing it',
    body: 'A volunteer lawyer is checking whether there is a legal claim and a court that can hear it.',
  },
  {
    status: 'ACCEPTED',
    no: '03',
    title: 'Accepted',
    body: 'A lawyer found a claim worth taking to court. Its public page is being prepared.',
  },
  {
    status: 'LISTED',
    no: '04',
    title: 'Listed for funding',
    body: 'The matter is on the docket, open for pledges.',
  },
]

const MATTER_INDEX: Record<string, number> = { RECEIVED: 0, REVIEWING: 1, ACCEPTED: 2, LISTED: 3 }

const STEPS: { status: TrackStatus; no: string; title: string; body: string }[] = [
  {
    status: 'NEW',
    no: '01',
    title: 'Received',
    body: 'Your referral is with our volunteer lawyers.',
  },
  {
    status: 'CONTACTED',
    no: '02',
    title: 'Reached out',
    body: 'We have reached the person, or their circle, in the way that was safe for the situation.',
  },
  {
    status: 'ASSISTED',
    no: '03',
    title: 'Assisted',
    body: 'A lawyer is working the matter on record, for free.',
  },
  {
    status: 'CLOSED',
    no: '04',
    title: 'Closed',
    body: 'The matter has been concluded. Whether it became a public case, you may see on the docket.',
  },
]

const STATUS_TO_INDEX: Record<string, number> = {
  NEW: 0,
  CONTACTED: 1,
  ASSISTED: 2,
  CLOSED: 3,
}

export default function TrackReferral({ initialCode, autoCheck = false }: { initialCode?: string; autoCheck?: boolean }) {
  const [code, setCode] = useState(initialCode ?? '')
  const [result, setResult] = useState<TrackResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Arriving from "Check progress" with ?code= looks the number up straight away,
  // so the person is not asked to press a second button.
  const inputRef = useRef<HTMLInputElement>(null)
  const outcomeRef = useRef<HTMLDivElement>(null)
  const autoChecked = useRef(false)
  useEffect(() => {
    if (!autoCheck || autoChecked.current || !initialCode || initialCode.trim().length < 12) return
    autoChecked.current = true
    void lookup(initialCode)
  }, [autoCheck, initialCode]) // lookup is stable enough for a one-shot check

  // Move focus to what the check produced: the outcome, or the field to correct.
  useEffect(() => {
    if (result) outcomeRef.current?.focus()
  }, [result])
  useEffect(() => {
    if (error) inputRef.current?.focus()
  }, [error])

  function submit(e: FormEvent) {
    e.preventDefault()
    void lookup(code)
  }

  async function lookup(raw: string) {
    const value = raw.trim().toUpperCase()
    if (value.length < 12) {
      setError('Enter the full reference number, GAER-XXXX-XXXX, as it was shown when you sent the matter.')
      return
    }
    setError('')
    setBusy(true)
    setResult(null)
    try {
      const res = await fetch(`/api/referrals/track?code=${encodeURIComponent(value)}`)
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Could not check this number')
      const kind = body.kind === 'matter' ? 'matter' : body.found ? 'referral' : 'unknown'
      setResult({
        code: value,
        kind,
        status: kind === 'unknown' ? 'unknown' : String(body.status),
        createdAt: kind === 'unknown' ? null : (body.createdAt as string | null),
        publicId: kind === 'matter' ? ((body.publicId as string | null) ?? null) : null,
      })
      if (kind !== 'unknown') void track({ name: 'referral_tracked', props: { status: body.status } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check this number')
    } finally {
      setBusy(false)
    }
  }

  const steps = result?.kind === 'matter' ? MATTER_STEPS : STEPS
  const reachedIndex =
    result && result.kind !== 'unknown'
      ? (result.kind === 'matter' ? MATTER_INDEX[result.status] : STATUS_TO_INDEX[result.status]) ?? 0
      : null
  const notTaken = result?.kind === 'matter' && result.status === 'NOT_TAKEN'

  return (
    <div className="referral-track">
      <form onSubmit={submit} className="track-form">
        <label htmlFor="referral-code">Your reference number</label>
        <input
          id="referral-code"
          ref={inputRef}
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="GAER-XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'referral-code-hint referral-code-error' : 'referral-code-hint'}
        />
        <p id="referral-code-hint" className="muted" style={{ marginTop: 8, fontSize: '0.9rem' }}>
          It looks like GAER-XXXX-XXXX. No account is needed. The number shows progress only, never names or details.
        </p>
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Looking…' : 'Check progress'}
        </button>
      </form>
      {error && (
        <p id="referral-code-error" role="alert" className="gate-error">
          {error}
        </p>
      )}
      {result && result.status === 'unknown' && (
        <div className="track-outcome" aria-live="polite" ref={outcomeRef} tabIndex={-1}>
          <p className="kicker">No match</p>
          <p>
            Nothing is filed under this number. Check each letter and digit, then try again.
          </p>
        </div>
      )}
      {result && notTaken && (
        <div className="track-outcome" aria-live="polite" ref={outcomeRef} tabIndex={-1}>
          <p className="kicker">Reference number {result.code}</p>
          <p>
            After review, this is not a matter we can take to court. You may still be entitled to free legal aid from
            the government: call the NALSA helpline on <a href="tel:15100">15100</a>.
          </p>
        </div>
      )}
      {result && result.kind !== 'unknown' && !notTaken && (
        <div className="track-outcome" aria-live="polite" ref={outcomeRef} tabIndex={-1}>
          <p className="kicker">
            Reference number {result.code} · sent{' '}
            {result.createdAt ? new Date(result.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : ''}
          </p>
          <ol className="track-steps">
            {steps.map((s, i) => {
              const reached = reachedIndex !== null && i <= reachedIndex
              const current = reachedIndex === i
              return (
                <li
                  key={s.status}
                  className={`track-step${reached ? ' reached' : ''}${current ? ' current' : ''}`}
                  aria-current={current ? 'step' : undefined}
                >
                  <span className="step-no">{s.no}</span>
                  <div>
                    <h3>
                      {s.title}
                      <span className="sr-only">
                        {' '}
                        {reached && !current ? 'Done' : current ? 'Now' : 'Not yet'}
                      </span>
                    </h3>
                    <p>{reached ? s.body : 'Next step: it will show up here when it happens.'}</p>
                  </div>
                </li>
              )
            })}
          </ol>
          {result.publicId && (
            <p>
              <a className="button" href={`/campaigns/${result.publicId}`}>
                See the public page
              </a>
            </p>
          )}
          <p className="privacy-note">
            This page shows progress, not particulars. The details of the matter stay with the lawyers who review it.
          </p>
        </div>
      )}
    </div>
  )
}
