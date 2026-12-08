'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatRupees } from '@/lib/money'

export interface DisbursementPanelData {
  netRaisedPaise: number
  disbursedPaise: number
  sweptToFundPaise: number
  balancePaise: number
  disbursements: { id: string; category: string; amountPaise: number; note: string | null; payee: string | null; createdAt: string }[]
}

const CATEGORY_LABEL: Record<string, string> = {
  COURT_FEE: 'Court fee',
  LAWYER_DISBURSEMENT: "Lawyer's expenses",
  FILING: 'Filing costs',
  MISC: 'Other',
}

export default function DisbursementPanel({
  caseId,
  stage,
  ledger,
}: {
  caseId: string
  stage: string
  ledger: DisbursementPanelData
}) {
  const router = useRouter()
  const [category, setCategory] = useState('COURT_FEE')
  const [amountRupees, setAmountRupees] = useState('')
  const [payee, setPayee] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [settlement, setSettlement] = useState('')

  async function release(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await fetch(`/api/campaigns/${caseId}/disbursements`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ category, amountRupees, payee, note }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Could not record the disbursement')
      setAmountRupees('')
      setPayee('')
      setNote('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the disbursement')
    } finally {
      setBusy(false)
    }
  }

  async function settle() {
    setError('')
    setSettlement('')
    setBusy(true)
    try {
      const res = await fetch(`/api/campaigns/${caseId}/settle`, { method: 'POST' })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Settlement failed')
      setSettlement(JSON.stringify(body))
      const failed = Number(body.refundFailures ?? 0)
      const errored = Array.isArray(body.errors) ? body.errors.length : 0
      if (failed > 0 || errored > 0) {
        setError(
          `Settlement ran, but ${failed} refund(s) failed and ${errored} case(s) had errors. Failed refunds will be retried on the next run. Check the audit log.`,
        )
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settlement failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="staff-panel">
      <h2>Money</h2>
      <dl className="ledger-totals">
        <div>
          <dt>Raised (net)</dt>
          <dd>{formatRupees(ledger.netRaisedPaise)}</dd>
        </div>
        <div>
          <dt>Disbursed</dt>
          <dd>{formatRupees(ledger.disbursedPaise)}</dd>
        </div>
        <div>
          <dt>Swept to response fund</dt>
          <dd>{formatRupees(ledger.sweptToFundPaise)}</dd>
        </div>
        <div>
          <dt>Balance</dt>
          <dd>{formatRupees(ledger.balancePaise)}</dd>
        </div>
      </dl>

      {ledger.disbursements.length === 0 ? (
        <p className="docs-empty">No disbursements recorded.</p>
      ) : (
        <ul className="doc-list">
          {ledger.disbursements.map((d) => (
            <li key={d.id} className="doc-item">
              <div className="doc-meta">
                <strong>
                  {formatRupees(d.amountPaise)} · {CATEGORY_LABEL[d.category] ?? d.category}
                </strong>
                <small>
                  {d.payee ?? 'No payee'} · {d.note ?? ''} ·{' '}
                  {new Date(d.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </small>
              </div>
            </li>
          ))}
        </ul>
      )}

      {['FUNDED', 'ASSIGNED', 'FILED', 'IN_PROGRESS', 'RESOLVED'].includes(stage) && (
      <form className="staff-form" onSubmit={release}>
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Amount in rupees
          <input inputMode="decimal" value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} required />
        </label>
        <label>
          Payee
          <input value={payee} onChange={(e) => setPayee(e.target.value)} required />
        </label>
        <label>
          Note (shown publicly, do not include the payee)
          <input value={note} onChange={(e) => setNote(e.target.value)} required />
        </label>
        <button type="submit" disabled={busy}>
          Record disbursement
        </button>
      </form>
      )}

      {['LIVE', 'EXPIRED', 'FUNDED'].includes(stage) && (
        <div className="staff-form">
          <button type="button" disabled={busy} onClick={() => void settle()}>
            Run deadline settlement
          </button>
        </div>
      )}
      {/* Outside the stage gate: settlement moves the case to CLOSED, which hides the button above. */}
      {settlement && <pre className="staff-json">{settlement}</pre>}

      {error && (
        <p role="alert" className="gate-error">
          {error}
        </p>
      )}
    </section>
  )
}
