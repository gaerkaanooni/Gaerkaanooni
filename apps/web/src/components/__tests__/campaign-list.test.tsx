import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import CampaignList from '@/components/CampaignList'

const liveCampaign = {
  id: 'c1',
  matterNo: 3,
  title: 'Yamuna cleanup',
  summary: 'Cleaning up the river.',
  description: 'A long-form description of the matter.',
  category: 'ENVIRONMENT',
  region: 'Delhi',
  entryType: 'FUNDED' as const,
  stage: 'LIVE',
  goalAmountPaise: 500_000,
  raisedPaise: 250_000,
  deadlineAt: new Date(Date.now() + 9 * 24 * 60 * 60 * 1000),
  publishedAt: new Date('2026-01-01T00:00:00Z'),
  backerCount: 2,
  supporterCount: 5,
  contributionCount: 2,
  updates: [],
}

describe('CampaignList', () => {
  it('shows an empty state when no campaigns are live', () => {
    render(<CampaignList campaigns={[]} />)
    expect(screen.getByText('No matters are open right now')).toBeInTheDocument()
    expect(screen.getByText(/once a lawyer has screened them/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /bring a matter/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /refer someone/i })).not.toBeInTheDocument()
  })

  it('links each campaign to its detail page with progress and support count', () => {
    render(<CampaignList campaigns={[liveCampaign]} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Yamuna cleanup')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/campaigns/c1')
    expect(screen.getByText('50%')).toBeInTheDocument()
    expect(screen.getByText('2 backers')).toBeInTheDocument()
    expect(screen.getByText('№ 0003')).toBeInTheDocument()
    expect(screen.getByText('Raising funds')).toBeInTheDocument()
    expect(screen.getByText('Pollution or environment · Delhi')).toBeInTheDocument()
    expect(screen.getByText('Read this matter')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /share of the goal raised/i })).toHaveAttribute('aria-valuenow', '50')
  })

  it('shows CLOSING and no funding bar once a LIVE matter passes its deadline', () => {
    render(<CampaignList campaigns={[{ ...liveCampaign, deadlineAt: new Date('2020-01-01T00:00:00Z') }]} />)
    expect(screen.getByText('Closing')).toBeInTheDocument()
    expect(screen.getByText('Deadline passed, being settled')).toBeInTheDocument()
    expect(screen.queryByTestId('funding-bar')).not.toBeInTheDocument()
  })

  it('marks response-fund matters with an URGENT stamp', () => {
    render(<CampaignList campaigns={[{ ...liveCampaign, entryType: 'DISPATCHED' as const }]} />)
    expect(screen.getByText('Urgent')).toBeInTheDocument()
  })
})
