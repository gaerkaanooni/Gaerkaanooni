'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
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
  const pathname = usePathname()
  const cur = (href: string) => (pathname === href ? ('page' as const) : undefined)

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
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <span className="brand">
        <Link href="/" className="wordmark">
          <Logo size={26} tone="seal" />
          <span>
            Gaer<em>kaanooni</em>
          </span>
        </Link>
        <span className="devanagari" lang="hi" aria-hidden="true">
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
        <Link href="/submit" aria-current={cur('/submit')}>
          Get help
        </Link>
        <Link href="/response" className="nav-urgent" aria-current={cur('/response')}>
          Urgent help
        </Link>
        <Link href="/learn" aria-current={cur('/learn')}>
          Learn
        </Link>
        <Link href="/volunteer" aria-current={cur('/volunteer')}>
          Volunteer
        </Link>
        <Link href="/about" aria-current={cur('/about')}>
          About
        </Link>
        {signedIn ? (
          <>
            {kind === 'public' && (
              <Link href="/my" aria-current={cur('/my')}>
                My docket
              </Link>
            )}
            {isStaff && (
              <Link href="/dashboard" aria-current={cur('/dashboard')}>
                Dashboard
              </Link>
            )}
            <button className="signout" onClick={handleSignOut}>
              Sign out
            </button>
          </>
        ) : (
          <Link href="/login" aria-current={cur('/login')}>
            Sign in
          </Link>
        )}
      </span>
    </nav>
  )
}
