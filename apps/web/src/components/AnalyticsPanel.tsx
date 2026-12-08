import type { Analytics } from '@pil/db'
import { categoryLabel, isCategory } from '@pil/domain'
import { formatRupees } from '@/lib/money'

function Figures({ rows }: { rows: { label: string; value: string | number }[] }) {
  return (
    <dl className="ops-pairs">
      {rows.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function AnalyticsPanel({ analytics }: { analytics: Analytics }) {
  const { totals, money, conversion, topCategories, recentWeekly, responseFundBalancePaise } = analytics
  const decided = conversion.liveCampaigns + conversion.fundedCampaigns
  return (
    <div className="ops-cards">
      <section className="ops-card" aria-labelledby="an-totals">
        <h3 id="an-totals">Totals</h3>
        <Figures
          rows={[
            { label: 'Submissions', value: totals.submissions },
            { label: 'Live', value: totals.live },
            { label: 'Funded', value: totals.funded },
            { label: 'Dispatched', value: totals.dispatched },
            { label: 'Awaiting funds', value: totals.awaitingFunds },
          ]}
        />
      </section>
      <section className="ops-card" aria-labelledby="an-money">
        <h3 id="an-money">Money</h3>
        <Figures
          rows={[
            { label: 'Raised', value: formatRupees(money.totalRaisedPaise) },
            { label: 'Refunded', value: formatRupees(money.totalRefundedPaise) },
            { label: 'Average pledge', value: formatRupees(money.avgBackPaise) },
            { label: 'Backers', value: money.backerCount },
            { label: 'Response fund', value: formatRupees(responseFundBalancePaise) },
          ]}
        />
      </section>
      <section className="ops-card" aria-labelledby="an-conversion">
        <h3 id="an-conversion">Conversion</h3>
        <p className="ops-big">{conversion.ratePercent}%</p>
        <p className="muted">
          {conversion.fundedCampaigns} of {decided} listed matter{decided === 1 ? '' : 's'} reached the goal.
        </p>
      </section>
      <section className="ops-card" aria-labelledby="an-categories">
        <h3 id="an-categories">Top categories</h3>
        {topCategories.length === 0 ? (
          <p className="docs-empty">No matters yet.</p>
        ) : (
          <Figures
            rows={topCategories.map((c) => ({
              label: isCategory(c.category) ? categoryLabel(c.category) : c.category,
              value: c.count,
            }))}
          />
        )}
      </section>
      <section className="ops-card ops-card-wide" aria-labelledby="an-weekly">
        <h3 id="an-weekly">Weekly pledges</h3>
        {recentWeekly.length === 0 ? (
          <p className="docs-empty">No pledges yet.</p>
        ) : (
          <Figures
            rows={recentWeekly.map((w) => ({
              label: `Week of ${w.week}`,
              value: `${w.contributions} pledge${w.contributions === 1 ? '' : 's'} · ${formatRupees(w.grossPaise)}`,
            }))}
          />
        )}
      </section>
    </div>
  )
}
