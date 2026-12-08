import type { FinancialSummary } from '@pil/db'
import { formatRupees } from '@/lib/money'

export default function FinancialSummaryCard({ summary }: { summary: FinancialSummary }) {
  const rows = [
    { label: 'Total raised', value: summary.totalRaisedPaise },
    { label: 'Refunded', value: summary.totalRefundedPaise },
    { label: 'Disbursed', value: summary.totalDisbursedPaise },
    { label: 'Response fund', value: summary.responseFundBalancePaise },
  ]
  return (
    <dl className="ops-figures">
      {rows.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>{formatRupees(r.value)}</dd>
        </div>
      ))}
    </dl>
  )
}
