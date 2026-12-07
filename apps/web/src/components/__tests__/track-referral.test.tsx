import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TrackReferral from '../TrackReferral'

describe('TrackReferral', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('demands the full docket number before calling the API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<TrackReferral />)
    await userEvent.type(screen.getByLabelText(/reference number/i), 'GAER')
    await userEvent.click(screen.getByRole('button', { name: /track my referral/i }))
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
    await userEvent.click(screen.getByRole('button', { name: /track my referral/i }))

    expect(await screen.findByText(/Docket № GAER-ABCD-2345/i)).toBeInTheDocument()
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
    await userEvent.click(screen.getByRole('button', { name: /track my referral/i }))
    expect(await screen.findByText(/No match/i)).toBeInTheDocument()
    expect(screen.queryByText(/Received/)).not.toBeInTheDocument()
  })
})
