import Link from 'next/link'
import { publishedGuides } from '@/lib/learn'

/** Home-page strip that points to the four know-your-rights guides. */
export default function RightsStrip() {
  return (
    <section aria-labelledby="rights-heading" className="rights-strip">
      <div className="section-head reveal">
        <span className="no">§ II</span>
        <h2 id="rights-heading">Know where you stand</h2>
        <span className="line" />
      </div>
      <p className="section-lede reveal">
        Most people who lose their rights never knew they had them. Short, plain guides.
      </p>
      <ul className="guide-grid">
        {publishedGuides().map((g) => (
          <li key={g.slug}>
            <Link href={`/learn/${g.slug}`} className="guide-card">
              <span className="guide-min">{g.minutes} min read</span>
              <h3>{g.title}</h3>
              <p>{g.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="learn-more">
        <Link href="/learn">All guides and legal words</Link>
      </p>
    </section>
  )
}
