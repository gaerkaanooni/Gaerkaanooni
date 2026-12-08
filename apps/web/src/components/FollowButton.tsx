'use client'

import { useState } from 'react'
import { track } from '@/lib/analytics'

/**
 * Follow a matter.  Uses a persistent button with
 * `aria-pressed` plus an `aria-live` region so screen readers hear the state
 * change ("Following" / "Follow").
 */
export default function FollowButton({ campaignId }: { campaignId: string }) {
  const [followed, setFollowed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function follow() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/follow`, { method: 'POST' })
      if (!res.ok) throw new Error('Follow failed')
      setFollowed(true)
      void track({ name: 'follow', props: { campaignId } })
    } catch {
      setError('Could not follow this matter.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="follow-panel">
      <p className="follow-line">Not ready to pledge? Follow this matter. It is free.</p>
      <button
        type="button"
        className="ghost"
        aria-pressed={followed}
        onClick={() => void follow()}
        disabled={busy || followed}
      >
        {followed ? 'Following' : busy ? 'Following…' : 'Follow'}
      </button>
      <span aria-live="polite" className="sr-only">
        {followed ? 'Following this matter' : ''}
      </span>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
