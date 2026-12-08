import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GUIDES, LAST_CHECKED, NOT_LEGAL_ADVICE, REVIEWER, getGuide } from '@/lib/learn'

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

  return (
    <main className="learn guide">
      <p className="kicker">
        <Link href="/learn">Learn</Link> · {guide.minutes} min read
      </p>
      <h1>{guide.title}</h1>
      {process.env.NODE_ENV !== 'production' && !guide.reviewed && (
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
