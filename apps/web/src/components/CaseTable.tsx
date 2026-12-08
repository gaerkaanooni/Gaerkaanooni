import type { CaseListRow } from '@pil/db'
import { formatMatterNo, stageGuide } from '@pil/domain'
import { formatRupees } from '@/lib/money'

export default function CaseTable({ rows }: { rows: CaseListRow[] }) {
  if (rows.length === 0) {
    return <p className="docs-empty">No matters yet. Each one appears here as soon as it is sent in.</p>
  }
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Matter</th>
            <th>Stage</th>
            <th>Raised</th>
            <th>Flags</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <span className="matter-no">{formatMatterNo(row.matterNo)}</span> {row.title}
              </td>
              <td>
                <span className={`stage stage-${row.stage.toLowerCase()}`}>{stageGuide(row.entryType, row.stage).label}</span>
              </td>
              <td>
                {formatRupees(row.raisedPaise)} of {formatRupees(row.goalAmountPaise)}
              </td>
              <td className="flags">
                <a href={`/dashboard/cases/${row.id}`} className="flag">
                  Case file
                </a>
                {row.overdueUpdate && <span className="flag">Update overdue</span>}
                {row.staleStage && <span className="flag">Stale stage</span>}
                {row.needsSignoff && <span className="flag flag-signoff">Needs sign-off</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
