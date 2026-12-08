'use client'

import { useEffect, useState } from 'react'

/**
 * Share a matter. `url` is absolute when NEXT_PUBLIC_SITE_URL is set, otherwise a
 * relative path; a relative path is resolved against the current origin once mounted.
 */
export default function ShareRow({ title, url }: { title: string; url: string }) {
  const [href, setHref] = useState(url)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (url.startsWith('/')) setHref(`${window.location.origin}${url}`)
  }, [url])

  async function copy() {
    try {
      await navigator.clipboard.writeText(href)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="share-row">
      <p className="share-line">Most people find a matter because someone they know shared it.</p>
      <span className="share-label">Share this matter</span>
      <a
        className="button ghost"
        href={`https://wa.me/?text=${encodeURIComponent(`${title} ${href}`)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        WhatsApp
      </a>
      <button type="button" className="ghost" onClick={() => void copy()}>
        {copied ? 'Link copied' : 'Copy link'}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? 'Link copied' : ''}
      </span>
    </div>
  )
}
