import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GUIDES, LAST_CHECKED, NOT_LEGAL_ADVICE, REVIEWER, getGuide, isGuidePublished, needsLegalReview } from '@/lib/learn'

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const guide = getGuide(slug)
  if (!guide) return {}
  return { title: guide.title, description: guide.summary }
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const guide = getGuide(slug)
  if (!guide) notFound()

  // Legal content is not shown to the public until a lawyer has signed it off.
  // The address stays live so links to it never dead-end.
  if (!isGuidePublished(guide)) {
    return (
      <main className="learn guide">
        <p className="kicker">
          <Link href="/learn">Learn</Link>
        </p>
        <h1>{guide.title}</h1>
        <p className="lede">
          This guide is being reviewed by a practising lawyer before we publish it. We would rather be late than wrong
          about your rights.
        </p>
        <section className="guide-section emphasis">
          <h2>If you need help now</h2>
          <p>
            For a free government lawyer, call the legal aid helpline on <a href="tel:15100">15100</a>. In immediate
            danger, call <a href="tel:112">112</a>.
          </p>
          <p>
            If an eviction, demolition or detention is days away, use <Link href="/response">urgent help</Link>.
          </p>
        </section>
        <p>
          <Link href="/learn">Back to Learn</Link>
        </p>
      </main>
    )
  }

  return (
    <main className="learn guide">
      <p className="kicker">
        <Link href="/learn">Learn</Link> · {guide.minutes} min read
      </p>
      <h1>{guide.title}</h1>
      {needsLegalReview(guide) && (
        <p className="draft-banner" role="note">
          Draft: awaiting review by a practising lawyer
        </p>
      )}
      {guide.reviewed && (
        <p className="muted" role="note">
          Reviewed by {REVIEWER}, a practising lawyer.
        </p>
      )}
      <p className="lede">{guide.intro ?? guide.summary}</p>

      {guide.sections.map((s) => (
        <section key={s.heading} className={`guide-section${s.emphasis ? ' emphasis' : ''}`}>
          <h2>{s.heading}</h2>
          {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
          {s.list && (
            <ul>
              {s.list.map((li) => (
                <li key={li}>{li}</li>
              ))}
            </ul>
          )}
          {s.after?.map((p) => <p key={p}>{p}</p>)}
        </section>
      ))}

      {guide.sources.length > 0 && (
        <section className="guide-sources" aria-labelledby="sources-heading">
          <h2 id="sources-heading">Sources</h2>
          <ul>
            {guide.sources.map((src) => (
              <li key={src.url}>
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.label} <span className="sr-only">(opens in a new tab)</span>
                  <span aria-hidden="true"> ↗</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="guide-checked">Last checked: {LAST_CHECKED}</p>
      <p className="guide-note">{NOT_LEGAL_ADVICE}</p>

      <div className="cta-row">
        {guide.actions.map((a, i) => (
          <a key={a.href} href={a.href} className={i === 0 ? 'button' : 'button ghost'}>
            {a.label}
          </a>
        ))}
      </div>
    </main>
  )
}
