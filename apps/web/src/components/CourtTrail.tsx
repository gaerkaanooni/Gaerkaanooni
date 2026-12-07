import type { CourtTrail as CourtTrailData } from '@pil/db'

const FROM_ASSIGNED = ['ASSIGNED', 'FILED', 'IN_PROGRESS', 'RESOLVED']

const dateLabel = (d: Date | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : null

export default function CourtTrail({ trail }: { trail: CourtTrailData | null }) {
  if (!trail || !FROM_ASSIGNED.includes(trail.stage)) return null
  const rows: [string, string | null][] = [
    ['Counsel', trail.counsel.length > 0 ? trail.counsel.join(', ') : null],
    ['Court', trail.courtName],
    ['Filing reference', trail.filingRef],
    ['Filed on', dateLabel(trail.filedAt)],
    ['Outcome', trail.stage === 'RESOLVED' ? trail.outcomeSummary : null],
  ]
  const shown = rows.filter((r): r is [string, string] => r[1] !== null)
  if (shown.length === 0) return null
  return (
    <section className="court-trail" aria-labelledby="court-trail-heading">
      <h2 id="court-trail-heading">In court</h2>
      <dl>
        {shown.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
