import type { CaseLedger as CaseLedgerData } from '@pil/db'

function money(paise: number): string {
  const whole = paise % 100 === 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(paise / 100)
}

const dateLabel = (d: Date) =>
  new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

const CATEGORY_LABEL: Record<string, string> = {
  COURT_FEE: 'Court fee',
  LAWYER_DISBURSEMENT: 'Counsel expenses',
  FILING: 'Filing costs',
  MISC: 'Other',
}

export default function CaseLedger({ ledger }: { ledger: CaseLedgerData | null }) {
  if (!ledger) return null
  const rows: [string, number][] = [
    ['Pledged', ledger.grossRaisedPaise],
    ['Platform and payment fee (5%)', ledger.feesPaise],
    ['Reached the case', ledger.netRaisedPaise],
    ['Released so far', ledger.disbursedPaise],
  ]
  if (ledger.sweptToFundPaise > 0) rows.push(['Moved to the response fund', ledger.sweptToFundPaise])
  if (ledger.refundedPaise > 0) rows.push(['Refunded to backers', ledger.refundedPaise])
  rows.push(['Balance held for this matter', ledger.balancePaise])

  return (
    <section className="case-ledger" aria-labelledby="case-ledger-heading">
      <h2 id="case-ledger-heading">Where the money stands</h2>
      <dl className="ledger-totals">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{money(value)}</dd>
          </div>
        ))}
      </dl>
      {ledger.disbursements.length === 0 ? (
        <p className="muted">No money has been released yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {ledger.disbursements.map((d) => (
                <tr key={d.id}>
                  <td>{dateLabel(d.createdAt)}</td>
                  <td>{CATEGORY_LABEL[d.category] ?? 'Other'}</td>
                  <td>{money(d.amountPaise)}</td>
                  <td>{d.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
