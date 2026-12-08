import type { FinancialSummary } from '@pil/db'
import { formatRupees } from '@/lib/money'

export interface StageCounts {
  submitted: number
  live: number
  funded: number
  resolved: number
}

/**
 * Operationally focused KPI strip for the admin dashboard. Money figures come
 * from the audited ledger (`FinancialSummary`) and funnel figures from raw stage
 * counts — pure presentation, no business logic here.
 */
export default function DashboardKpis({
  finance,
  stages,
}: {
  finance: FinancialSummary
  stages: StageCounts
}) {
  const netRaised = finance.totalRaisedPaise - finance.totalRefundedPaise
  const tiles: { label: string; value: string | number }[] = [
    { label: 'Net raised', value: formatRupees(netRaised) },
    { label: 'Response fund', value: formatRupees(finance.responseFundBalancePaise) },
    { label: 'Submitted', value: stages.submitted },
    { label: 'Live', value: stages.live },
    { label: 'Funded', value: stages.funded },
    { label: 'Resolved', value: stages.resolved },
  ]
  return (
    <dl className="ops-kpis" aria-label="Key metrics">
      {tiles.map((t) => (
        <div className="ops-kpi" key={t.label}>
          <dt>{t.label}</dt>
          <dd>{t.value}</dd>
        </div>
      ))}
    </dl>
  )
}
