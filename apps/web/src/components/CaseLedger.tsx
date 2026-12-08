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
  LAWYER_DISBURSEMENT: "Lawyer's expenses",
  FILING: 'Filing costs',
  MISC: 'Other',
}

interface Row {
  label: string
  helper?: string
  value: number
}

export default function CaseLedger({ ledger }: { ledger: CaseLedgerData | null }) {
  if (!ledger) return null
  const rows: Row[] = [
    { label: 'Pledged by the public', value: ledger.grossRaisedPaise },
    {
      label: 'Platform and payment fee (5%)',
      helper: 'Taken from pledges, never added on top.',
      value: ledger.feesPaise,
    },
    { label: 'Reached this matter', value: ledger.netRaisedPaise },
  ]
  if (ledger.reservedSurplusPaise > 0) {
    rows.push({
      label: 'Raised above the goal',
      helper: 'Split after the deadline: three quarters stays with this matter, one quarter goes to the response fund.',
      value: ledger.reservedSurplusPaise,
    })
  }
  rows.push({
    label: 'Paid out so far',
    helper: 'Listed below, each with what it paid for.',
    value: ledger.disbursedPaise,
  })
  if (ledger.sweptToFundPaise > 0) {
    rows.push({
      label: 'Moved to the response fund',
      helper: 'A quarter of anything raised above the goal.',
      value: ledger.sweptToFundPaise,
    })
  }
  if (ledger.refundedPaise > 0) rows.push({ label: 'Refunded to backers', value: ledger.refundedPaise })
  rows.push({ label: 'Held for this matter', value: ledger.balancePaise })

  return (
    <section className="case-ledger" aria-labelledby="case-ledger-heading">
      <h2 id="case-ledger-heading">Where the money stands</h2>
      <dl className="ledger-totals">
        {rows.map((r) => (
          <div key={r.label}>
            <dt>
              {r.label}
              {r.helper && <small className="ledger-helper">{r.helper}</small>}
            </dt>
            <dd>{money(r.value)}</dd>
          </div>
        ))}
      </dl>
      {ledger.disbursements.length === 0 ? (
        <p className="muted">No money has been paid out yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>What it paid for</th>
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
