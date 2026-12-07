'use client'

import { FormEvent, useState } from 'react'
import { track } from '@/lib/analytics'

/**
 * Referral tracking — the referrer's side of the journey.
 *
 * The docket number is the whole interface: no account, no personal data, and
 * the response can only ever carry a status word plus when the referral was
 * filed. That contract is what makes the number safe to share aloud.
 */

type TrackStatus = 'NEW' | 'CONTACTED' | 'ASSISTED' | 'CLOSED'

interface TrackResult {
  code: string
  status: TrackStatus | 'unknown'
  createdAt: string | null
}

const STEPS: { status: TrackStatus; no: string; title: string; body: string }[] = [
  {
    status: 'NEW',
    no: '01',
    title: 'Received',
    body: 'Your referral is with our volunteer lawyers, on the screening desk.',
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

export default function TrackReferral({ initialCode }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode ?? '')
  const [result, setResult] = useState<TrackResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = code.trim().toUpperCase()
    if (value.length < 12) {
      setError('Enter the full reference number, GAER-XXXX-XXXX, as it was shown when the referral was filed.')
      return
    }
    setError('')
    setBusy(true)
    setResult(null)
    try {
      const res = await fetch(`/api/referrals/track?code=${encodeURIComponent(value)}`)
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Could not track this referral')
      const incoming: TrackResult = {
        code: value,
        status: (body.status as TrackStatus) ?? 'unknown',
        createdAt: body.found ? (body.createdAt as string | null) : null,
      }
      setResult(incoming)
      if (body.found) void track({ name: 'referral_tracked', props: { status: body.status } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not track this referral')
    } finally {
      setBusy(false)
    }
  }

  const reachedIndex = result ? STATUS_TO_INDEX[result.status] ?? 0 : null

  return (
    <div className="referral-track">
      <form onSubmit={submit} className="track-form">
        <label htmlFor="referral-code">Your reference number</label>
        <input
          id="referral-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="GAER-XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-describedby="referral-code-hint"
        />
        <p id="referral-code-hint" className="muted" style={{ marginTop: 8, fontSize: '0.9rem' }}>
          Quoted verbatim when your referral was filed. No account is needed. The number tracks the matter, not
          the person.
        </p>
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Looking…' : 'Track my referral'}
        </button>
      </form>
      {error && (
        <p role="alert" className="gate-error">
          {error}
        </p>
      )}
      {result && result.status === 'unknown' && (
        <div className="track-outcome" aria-live="polite">
          <p className="kicker">No match</p>
          <p>
            No referral is tracked under this number. If the screen was hard to read, check each letter with us, or
            return to the intake page.
          </p>
        </div>
      )}
      {result && result.status !== 'unknown' && (
        <div className="track-outcome" aria-live="polite">
          <p className="kicker">
            Docket № {result.code} · filed{' '}
            {result.createdAt ? new Date(result.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : ''}
          </p>
          <ol className="track-steps">
            {STEPS.map((s, i) => {
              const reached = reachedIndex !== null && i <= reachedIndex
              const current = reachedIndex === i
              return (
                <li key={s.status} className={`track-step${reached ? ' reached' : ''}${current ? ' current' : ''}`}>
                  <span className="step-no">{s.no}</span>
                  <div>
                    <h3>{s.title}</h3>
                    <p>{reached ? s.body : 'Next step: it will show up here when it happens.'}</p>
                  </div>
                </li>
              )
            })}
          </ol>
          <p className="privacy-note">
            This docket shows progress, not particulars. The details of the matter stay with the screening team; what
            you can be told here is shaped on what is safe to send.
          </p>
        </div>
      )}
    </div>
  )
}
