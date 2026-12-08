import Term from '@/components/Term'

const PROCESS: { no: string; title: string; body: React.ReactNode }[] = [
  {
    no: '01',
    title: 'Someone raises a matter',
    body: 'A person, a family or a community tells us what happened, in their own words. No lawyer is needed to begin.',
  },
  {
    no: '02',
    title: 'Lawyers screen it',
    body: 'A volunteer lawyer checks that there is a real legal claim and a court that can hear it. A matter that does not pass is not listed.',
  },
  {
    no: '03',
    title: 'The public funds it',
    body: 'Screened matters are listed with a goal and a deadline. You are charged when you pledge. If the goal is missed, every backer is refunded in full.',
  },
  {
    no: '04',
    title: 'It goes to court',
    body: (
      <>
        A lawyer is assigned, the matter is <Term k="Filing">filed</Term>, and each hearing is reported on its page
        until there is an order.
      </>
    ),
  },
]

const MONEY = [
  {
    stat: '95%',
    label: 'reaches the matter',
    body: '5% covers the platform and payment processing. It comes out of your pledge, never on top of it.',
  },
  {
    stat: '100%',
    label: 'refunded if the goal is missed',
    body: 'Miss the goal by the deadline and every backer gets the full amount back, to the original payment method.',
  },
  {
    stat: 'Ledger',
    label: 'public for every matter',
    body: "Each matter's page shows what was raised, what was released, and what it paid for.",
  },
  {
    stat: '25%',
    label: 'of any surplus',
    body: 'When a matter raises more than it needs, a quarter of the extra goes to the response fund for urgent matters.',
  },
]

export default function HowItWorks() {
  return (
    <>
      <div className="section-head reveal">
        <span className="no">§ III</span>
        <h2>How a matter reaches court</h2>
        <span className="line" />
      </div>

      <ol className="process">
        {PROCESS.map((s, i) => (
          <li className={`reveal d${i + 1}`} key={s.no}>
            <span className="step-no">{s.no}</span>
            <h3>{s.title}</h3>
            <p>{s.body}</p>
          </li>
        ))}
      </ol>

      <aside className="callout reveal">
        <h3>When it cannot wait</h3>
        <p>
          Evictions, demolitions and unlawful detentions move in hours. The <Term k="Response fund">response fund</Term> is a standing pool that lets a
          lawyer act the same day.
        </p>
      </aside>

      <div className="section-head reveal">
        <span className="no">§ IV</span>
        <h2>Where the money goes</h2>
        <span className="line" />
      </div>
      <p className="section-lede reveal">
        These are rules the platform enforces, not promises we hope to keep.
      </p>

      <div className="money-grid">
        {MONEY.map((m, i) => (
          <div className={`money-card reveal d${i + 1}`} key={m.label}>
            <span className="stat">{m.stat}</span>
            <h3>{m.label}</h3>
            <p>{m.body}</p>
          </div>
        ))}
      </div>
    </>
  )
}
