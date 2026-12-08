const ITEMS = [
  "The citizen's court fund",
  'Screened by lawyers',
  'Refunded in full if the goal is missed',
  '95% of every pledge reaches the matter',
  'Every rupee on a public ledger',
  'जनहित',
]

export default function LandingBanner() {
  const strip = [...ITEMS, ...ITEMS]
  return (
    <div className="banner" aria-label="How Gaerkaanooni works at a glance">
      <div className="banner-track">
        {strip.map((t, i) => (
          <span className="banner-item" key={i}>
            {t === 'जनहित' ? <span lang="hi">{t}</span> : t}
            <span aria-hidden="true" className="banner-sep">
              ✳
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}
