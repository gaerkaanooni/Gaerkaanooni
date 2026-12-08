const ROWS: [string, string][] = [
  ['Court fees', 'What the court charges to accept and process the petition.'],
  ['Filing costs', 'Drafting, printing, and serving papers on the other side.'],
  ["Lawyer's expenses", 'Travel and out-of-pocket costs. Our lawyers volunteer their time.'],
  ['Expert evidence', 'Reports from laboratories or specialists, when a matter needs them.'],
]

export default function MoneyPlan() {
  return (
    <section className="money-plan" aria-labelledby="money-plan-heading">
      <h2 id="money-plan-heading">What the money is for</h2>
      <dl>
        {ROWS.map(([term, text]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p className="money-plan-close">Every payment made from this matter&apos;s money is listed below, with what it paid for.</p>
    </section>
  )
}
