import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import MatterRoad from '../MatterRoad'
import StageExplainer from '../StageExplainer'
import MoneyPlan from '../MoneyPlan'
import CaseLedger from '../CaseLedger'

describe('MatterRoad', () => {
  it('marks earlier steps done, the current step, and later steps upcoming for a LIVE matter', () => {
    render(<MatterRoad entryType="FUNDED" stage="LIVE" />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(6)
    expect(items[0]).toHaveClass('road-done')
    expect(items[1]).toHaveClass('road-current')
    expect(items[1]).toHaveAttribute('aria-current', 'step')
    expect(items[1]).toHaveTextContent('Raising funds')
    expect(items[2]).toHaveClass('road-upcoming')
    expect(document.querySelectorAll('[aria-current="step"]')).toHaveLength(1)
  })

  it('puts FILED at the filed step', () => {
    render(<MatterRoad entryType="FUNDED" stage="FILED" />)
    const current = document.querySelector('[aria-current="step"]')
    expect(current).toHaveTextContent('Filed in court')
    expect(document.querySelectorAll('.road-done')).toHaveLength(3)
  })

  it('shows every step done up to a RESOLVED matter, which is the last step', () => {
    render(<MatterRoad entryType="FUNDED" stage="RESOLVED" />)
    expect(document.querySelectorAll('.road-done')).toHaveLength(5)
    expect(document.querySelector('[aria-current="step"]')).toHaveTextContent('Decided')
  })

  it('renders nothing for a CLOSED matter or the urgent track', () => {
    const { container, rerender } = render(<MatterRoad entryType="FUNDED" stage="CLOSED" />)
    expect(container).toBeEmptyDOMElement()
    rerender(<MatterRoad entryType="DISPATCHED" stage="DISPATCHED" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('StageExplainer', () => {
  it('shows the label, what it means and what comes next', () => {
    render(<StageExplainer entryType="FUNDED" stage="LIVE" />)
    expect(screen.getByRole('heading', { name: 'Where this matter stands' })).toBeInTheDocument()
    expect(screen.getByText('Raising funds')).toBeInTheDocument()
    expect(screen.getByText(/open for pledges until its deadline/)).toBeInTheDocument()
    expect(screen.getByText('Next:')).toBeInTheDocument()
  })

  it('omits "Next" when the matter has ended', () => {
    render(<StageExplainer entryType="FUNDED" stage="RESOLVED" />)
    expect(screen.queryByText('Next:')).not.toBeInTheDocument()
  })

  it('says Closing for a LIVE matter past its deadline', () => {
    render(<StageExplainer entryType="FUNDED" stage="LIVE" closing />)
    expect(screen.getByText('Closing')).toBeInTheDocument()
    expect(screen.getByText('Deadline passed. Pledges are being settled.')).toBeInTheDocument()
  })

  it('has an inline form for the backer page', () => {
    render(<StageExplainer entryType="FUNDED" stage="FILED" variant="inline" />)
    expect(screen.getByText(/^Where it stands: The court has received the petition/)).toBeInTheDocument()
  })
})

describe('MoneyPlan', () => {
  it('explains the four kinds of cost without inventing figures', () => {
    render(<MoneyPlan />)
    for (const t of ['Court fees', 'Filing costs', "Lawyer's expenses", 'Expert evidence']) {
      expect(screen.getByText(t)).toBeInTheDocument()
    }
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument()
  })
})

describe('CaseLedger', () => {
  const base = {
    grossRaisedPaise: 1_200_000,
    feesPaise: 60_000,
    netRaisedPaise: 1_140_000,
    refundedPaise: 0,
    sweptToFundPaise: 0,
    disbursedPaise: 0,
    reservedSurplusPaise: 0,
    balancePaise: 1_140_000,
    goalPaise: 1_000_000,
    backerCount: 3,
    disbursements: [],
    finalizedAt: null,
  }
  it('uses plain-word rows and hides the optional ones when zero', () => {
    render(<CaseLedger ledger={base} />)
    for (const t of ['Pledged by the public', 'Reached this matter', 'Paid out so far', 'Held for this matter']) {
      expect(screen.getByText(t)).toBeInTheDocument()
    }
    expect(screen.queryByText('Raised above the goal')).not.toBeInTheDocument()
    expect(screen.queryByText('Moved to the response fund')).not.toBeInTheDocument()
    expect(screen.queryByText('Refunded to backers')).not.toBeInTheDocument()
  })
  it('shows money above the goal as reserved until it is split', () => {
    render(<CaseLedger ledger={{ ...base, reservedSurplusPaise: 140_000, balancePaise: 1_000_000 }} />)
    expect(screen.getByText('Raised above the goal')).toBeInTheDocument()
    expect(screen.getByText(/three quarters stays with this matter/)).toBeInTheDocument()
  })
})
