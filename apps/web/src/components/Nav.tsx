'use client'

import Link from 'next/link'
import { useState } from 'react'
import Logo from '@/components/Logo'

export default function Nav({
  signedIn,
  isStaff,
  kind,
}: {
  signedIn: boolean
  isStaff?: boolean
  isAdmin?: boolean
  kind?: 'staff' | 'public' | null
}) {
  const [open, setOpen] = useState(false)

  async function handleSignOut() {
    if (kind === 'staff') {
      await fetch('/api/staff/logout', { method: 'POST' })
    } else {
      await fetch('/api/public-auth/logout', { method: 'POST' })
    }
    // Hard navigation: guarantees the cleared session is reflected even when
    // the tab holds stale client chunks after a redeploy.
    window.location.assign('/')
  }

  return (
    <nav aria-label="Primary">
      <span className="brand">
        <Link href="/" className="wordmark">
          <Logo size={26} tone="seal" />
          <span>
            Gaer<em>kaanooni</em>
          </span>
        </Link>
        <span className="devanagari" aria-hidden="true">
          ग़ैरक़ानूनी
        </span>
      </span>
      <button
        type="button"
        className={`nav-toggle${open ? ' open' : ''}`}
        aria-expanded={open}
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="bar" />
        <span className="bar" />
        <span className="bar" />
      </button>
      <span
        className={`links${open ? ' open' : ''}`}
        onClick={(e) => {
          const t = e.target as HTMLElement
          if (t.closest('a') || t.closest('button')) setOpen(false)
        }}
      >
        <Link href="/#docket">The docket</Link>
        <Link href="/submit">Bring a matter</Link>
        <Link href="/response">Urgent help</Link>
        <Link href="/volunteer">Volunteer</Link>
        <Link href="/about">About</Link>
        {signedIn ? (
          <>
            {kind === 'public' && (
              <Link href="/my">
                My docket
              </Link>
            )}
            {isStaff && <Link href="/dashboard">Dashboard</Link>}
            <button className="signout" onClick={handleSignOut}>
              Sign out
            </button>
          </>
        ) : (
          <Link href="/login">Sign in</Link>
        )}
      </span>
    </nav>
  )
}
