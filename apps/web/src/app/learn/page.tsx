import Link from 'next/link'
import { GUIDES } from '@/lib/learn'
import { GLOSSARY } from '@/lib/glossary'

export const metadata = {
  title: 'Know where you stand',
  description: 'Short, plain guides to your rights and to how courts work.',
}

export default function LearnPage() {
  return (
    <main className="learn">
      <section className="hero reveal">
        <p className="kicker">Learn</p>
        <h1>Know where you stand</h1>
        <p className="lede">Short, plain guides to your rights and to how courts work. Read one before you need it.</p>
      </section>

      <ul className="guide-grid">
        {GUIDES.map((g) => (
          <li key={g.slug}>
            <Link href={`/learn/${g.slug}`} className="guide-card">
              <span className="guide-min">{g.minutes} min read</span>
              <h2>{g.title}</h2>
              <p>{g.summary}</p>
            </Link>
          </li>
        ))}
      </ul>

      <span id="words" className="anchor" />
      <section aria-labelledby="words-heading" className="glossary">
        <h2 id="words-heading">Words you will see</h2>
        <dl>
          {GLOSSARY.map((g) => (
            <div key={g.term} className="glossary-row">
              <dt>{g.term}</dt>
              <dd>{g.plain}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  )
}
