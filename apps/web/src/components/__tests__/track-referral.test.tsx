import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TrackReferral from '../TrackReferral'

describe('TrackReferral', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('demands the full reference number before calling the API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<TrackReferral />)
    await userEvent.type(screen.getByLabelText(/reference number/i), 'GAER')
    await userEvent.click(screen.getByRole('button', { name: /check progress/i }))
    expect(await screen.findByText(/full reference number/i)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renders the four-step desk for a found referral', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ found: true, status: 'CONTACTED', createdAt: '2026-08-20T00:00:00.000Z' }),
          { status: 200 },
        ),
      ),
    )
    render(<TrackReferral initialCode="gaer-abcd-2345" />)
    await userEvent.click(screen.getByRole('button', { name: /check progress/i }))

    expect(await screen.findByText(/Reference number GAER-ABCD-2345/i)).toBeInTheDocument()
    expect(screen.getByText('Received')).toBeInTheDocument()
    expect(screen.getByText('Reached out')).toBeInTheDocument()
    expect(screen.getByText('Assisted')).toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
    // Privacy contract, stated on screen.
    expect(screen.getByText(/progress, not particulars/i)).toBeInTheDocument()
  })

  it('answers a wrong number with a neutral no-match, not an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ found: false }), { status: 200 })),
    )
    render(<TrackReferral />)
    await userEvent.type(screen.getByLabelText(/reference number/i), 'GAER-WXYZ-6789')
    await userEvent.click(screen.getByRole('button', { name: /check progress/i }))
    expect(await screen.findByText(/No match/i)).toBeInTheDocument()
    expect(screen.queryByText(/Received/)).not.toBeInTheDocument()
  })

  it('shows the four matter steps and a link to the public page once listed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ kind: 'matter', status: 'LISTED', createdAt: '2026-08-20T00:00:00.000Z', publicId: 'case_1' }),
          { status: 200 },
        ),
      ),
    )
    render(<TrackReferral initialCode="GAER-ABCD-2345" />)
    expect(screen.getByLabelText(/reference number/i)).toHaveValue('GAER-ABCD-2345')
    await userEvent.click(screen.getByRole('button', { name: /check progress/i }))

    expect(await screen.findByText('A lawyer is reviewing it')).toBeInTheDocument()
    expect(screen.getByText('Accepted')).toBeInTheDocument()
    expect(screen.getByText('Listed for funding')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /public page/i })).toHaveAttribute('href', '/campaigns/case_1')
  })

  it('points a matter that was not taken to free legal aid', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ kind: 'matter', status: 'NOT_TAKEN', createdAt: '2026-08-20T00:00:00.000Z', publicId: null }),
          { status: 200 },
        ),
      ),
    )
    render(<TrackReferral initialCode="GAER-ABCD-2345" />)
    await userEvent.click(screen.getByRole('button', { name: /check progress/i }))
    expect(await screen.findByText(/not a matter we can take to court/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '15100' })).toHaveAttribute('href', 'tel:15100')
  })
})
