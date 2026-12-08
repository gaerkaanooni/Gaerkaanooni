'use client'

import { useEffect, useState } from 'react'
import { formatRupees } from '@/lib/money'

/**
 * Small screens only (CSS): a bottom bar that returns the reader to the pledge
 * panel once it has scrolled out of view.
 */
export default function StickyBack({
  targetId,
  raisedPaise,
  goalPaise,
  comingSoon = false,
}: {
  targetId: string
  raisedPaise: number
  goalPaise: number
  /** Payments are not open yet: the bar leads to Follow, not to a pledge. */
  comingSoon?: boolean
}) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const el = document.getElementById(targetId)
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setShow(entry ? !entry.isIntersecting : false))
    observer.observe(el)
    return () => observer.disconnect()
  }, [targetId])

  useEffect(() => {
    document.body.classList.toggle('has-sticky-back', show)
    return () => document.body.classList.remove('has-sticky-back')
  }, [show])

  if (!show) return null

  function scrollToPanel() {
    const el = document.getElementById(targetId)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    el.focus({ preventScroll: true })
  }

  return (
    <div className="sticky-back">
      <p>
        <strong>{formatRupees(raisedPaise)}</strong> of {formatRupees(goalPaise)}
      </p>
      <button type="button" onClick={scrollToPanel}>
        {comingSoon ? 'Follow this matter' : 'Back this matter'}
      </button>
    </div>
  )
}
