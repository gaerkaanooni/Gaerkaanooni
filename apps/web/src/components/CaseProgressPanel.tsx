'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { stageGuide } from '@pil/domain'

export interface CaseProgressTrail {
  stage: string
  courtName: string | null
  filingRef: string | null
  filedAt: string | null
  resolvedAt: string | null
  outcomeSummary: string | null
  counsel: string[]
}

const dateLabel = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : null

export default function CaseProgressPanel({
  caseId,
  trail,
  canAdvance,
  entryType = 'FUNDED',
}: {
  caseId: string
  trail: CaseProgressTrail
  canAdvance: boolean
  entryType?: 'FUNDED' | 'DISPATCHED'
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [courtName, setCourtName] = useState('')
  const [filingRef, setFilingRef] = useState('')
  const [filedAt, setFiledAt] = useState('')
  const [note, setNote] = useState('')
  const [outcome, setOutcome] = useState('')

  async function advance(e: React.FormEvent, payload: Record<string, unknown>) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await fetch(`/api/campaigns/${caseId}/advance`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Could not update the case')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the case')
    } finally {
      setBusy(false)
    }
  }

  const fields: [string, string | null][] = [
    ['Lawyer', trail.counsel.length > 0 ? trail.counsel.join(', ') : null],
    ['Court', trail.courtName],
    ['Filing reference', trail.filingRef],
    ['Filed on', dateLabel(trail.filedAt)],
    ['Resolved on', dateLabel(trail.resolvedAt)],
    ['Outcome', trail.outcomeSummary],
  ]

  return (
    <section className="staff-panel">
      <h2>Case progress</h2>
      <p>
        Current stage: <span className={`stage stage-${trail.stage.toLowerCase()}`}>{stageGuide(entryType, trail.stage).label}</span>
      </p>
      <dl className="ledger-totals">
        {fields
          .filter((f): f is [string, string] => f[1] !== null)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>

      {canAdvance && trail.stage === 'FUNDED' && (
        <form className="staff-form" onSubmit={(e) => advance(e, { to: 'ASSIGNED' })}>
          <p>A volunteer lawyer must be approved for this matter first. The first approved lawyer becomes the lead lawyer.</p>
          <button type="submit" disabled={busy}>
            Mark lawyer assigned
          </button>
        </form>
      )}
      {canAdvance && trail.stage === 'ASSIGNED' && (
        <form
          className="staff-form"
          onSubmit={(e) =>
            advance(e, { to: 'FILED', courtName, filingRef, filedAt: filedAt || undefined })
          }
        >
          <label>
            Court name
            <input value={courtName} onChange={(e) => setCourtName(e.target.value)} required />
          </label>
          <label>
            Filing reference
            <input value={filingRef} onChange={(e) => setFilingRef(e.target.value)} required />
          </label>
          <label>
            Date filed
            <input type="date" value={filedAt} onChange={(e) => setFiledAt(e.target.value)} />
          </label>
          <button type="submit" disabled={busy}>
            Mark filed
          </button>
        </form>
      )}
      {canAdvance && trail.stage === 'FILED' && (
        <form className="staff-form" onSubmit={(e) => advance(e, { to: 'IN_PROGRESS', note })}>
          <label>
            Note for the public update
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} required />
          </label>
          <button type="submit" disabled={busy}>
            Mark hearings under way
          </button>
        </form>
      )}
      {canAdvance && trail.stage === 'IN_PROGRESS' && (
        <form className="staff-form" onSubmit={(e) => advance(e, { to: 'RESOLVED', outcomeSummary: outcome })}>
          <label>
            Outcome summary (at least 20 characters)
            <textarea value={outcome} onChange={(e) => setOutcome(e.target.value)} rows={4} required minLength={20} />
          </label>
          <button type="submit" disabled={busy}>
            Mark resolved
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="gate-error">
          {error}
        </p>
      )}
    </section>
  )
}
