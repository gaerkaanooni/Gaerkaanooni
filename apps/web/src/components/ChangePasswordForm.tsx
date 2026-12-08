'use client'

import { useState } from 'react'

const MIN_LENGTH = 10

/** Staff change their own password. The current password is asked for again on purpose. */
export default function ChangePasswordForm() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setDone(false)
    if (next.length < MIN_LENGTH) {
      setError(`The new password must be at least ${MIN_LENGTH} characters.`)
      return
    }
    if (next !== again) {
      setError('The two new passwords do not match.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const res = await fetch('/api/staff/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Could not change the password')
      setCurrent('')
      setNext('')
      setAgain('')
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the password')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="staff-form">
      <label htmlFor="pw-current">Current password</label>
      <input
        id="pw-current"
        type="password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        autoComplete="current-password"
        required
      />
      <label htmlFor="pw-new">New password</label>
      <input
        id="pw-new"
        type="password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        autoComplete="new-password"
        aria-describedby="pw-new-hint"
        required
      />
      <p id="pw-new-hint" className="muted" style={{ fontSize: '0.9rem' }}>
        At least {MIN_LENGTH} characters. A few unrelated words is stronger than one clever word.
      </p>
      <label htmlFor="pw-again">New password, again</label>
      <input
        id="pw-again"
        type="password"
        value={again}
        onChange={(e) => setAgain(e.target.value)}
        autoComplete="new-password"
        required
      />
      {error && (
        <p role="alert" className="gate-error">
          {error}
        </p>
      )}
      {done && <p role="status">Password changed. Use the new one the next time you sign in.</p>}
      <button type="submit" disabled={busy}>
        {busy ? 'Changing…' : 'Change password'}
      </button>
    </form>
  )
}
