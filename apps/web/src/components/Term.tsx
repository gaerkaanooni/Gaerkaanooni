'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { findTerm } from '@/lib/glossary'

/**
 * A legal word with its plain meaning one tap away. Renders the children as a
 * button (dotted underline) that toggles an inline definition. Works on touch
 * and keyboard; Escape and an outside click close it.
 * Usage: <Term k="Stay">stay</Term>. Use on the first occurrence of a word only.
 */
export default function Term({ k, children }: { k: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const entry = findTerm(k)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onDown = (e: Event) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
    }
  }, [open])

  if (!entry) return <>{children}</>

  return (
    <span className="term" ref={wrap}>
      <button
        type="button"
        className="term-btn"
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {children}
      </button>
      {open && (
        <span role="note" id={id} className="term-pop">
          <strong>{entry.term}.</strong> {entry.plain}{' '}
          <a href="/learn#words">More words</a>
        </span>
      )}
    </span>
  )
}
