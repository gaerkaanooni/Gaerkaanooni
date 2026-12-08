import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import IntakeForm from '../IntakeForm'
import ResponseIntakeForm from '../ResponseIntakeForm'

const STORY = 'Our landlord has locked the house and thrown our things outside.'

describe('IntakeForm (self mode)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('asks plain questions and no title, goal or deadline', () => {
    render(<IntakeForm initialFor="self" />)
    expect(screen.getByLabelText(/what happened/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/where did it happen/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/how can a lawyer reach you/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/title/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/goal/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/deadline/i)).not.toBeInTheDocument()
    expect(screen.getByText('A volunteer lawyer reads it.')).toBeInTheDocument()
  })

  it('lists every problem in one alert, links each to its field and focuses the first', async () => {
    render(<IntakeForm initialFor="self" />)
    await userEvent.type(screen.getByLabelText(/what happened/i), 'Too short')
    await userEvent.click(screen.getByRole('button', { name: /send to our lawyers/i }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/at least 30 characters/i)
    expect(alert).toHaveTextContent(/where it happened/i)
    expect(alert).toHaveTextContent(/phone number or email/i)
    expect(screen.getByLabelText(/what happened/i)).toHaveFocus()
    expect(screen.getByLabelText(/what happened/i)).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows the urgent-help callout when something is about to happen', async () => {
    render(<IntakeForm initialFor="self" />)
    expect(screen.queryByText(/use urgent help instead/i)).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(/yes, within days/i))
    expect(screen.getByText(/use urgent help instead/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /go to urgent help/i })).toHaveAttribute('href', '/response')
  })

  it('posts the plain payload and shows the reference number', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ id: 'c1', stage: 'SUBMITTED', trackingCode: 'GAER-ABCD-2345' }), { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<IntakeForm initialFor="self" />)
    await userEvent.type(screen.getByLabelText(/what happened/i), STORY)
    await userEvent.type(screen.getByLabelText(/where did it happen/i), 'Dwarka, Delhi')
    await userEvent.selectOptions(screen.getByLabelText(/what kind of matter/i), 'HOUSING')
    await userEvent.type(screen.getByLabelText(/how can a lawyer reach you/i), '9876543210')
    await userEvent.click(screen.getByLabelText(/keep my name private/i))
    await userEvent.click(screen.getByRole('button', { name: /send to our lawyers/i }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/campaigns', expect.objectContaining({ method: 'POST' })))
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string)
    expect(body).toMatchObject({
      whatHappened: STORY,
      where: 'Dwarka, Delhi',
      affects: 'SELF',
      category: 'HOUSING',
      urgent: false,
      contact: '9876543210',
      isAnonymous: true,
    })
    expect(body).not.toHaveProperty('title')
    expect(body).not.toHaveProperty('goalAmountPaise')

    expect(await screen.findByText(/your matter is with our lawyers/i)).toBeInTheDocument()
    expect(screen.getByText('GAER-ABCD-2345')).toBeInTheDocument()
    expect(screen.getByText(/keep this number/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /check progress/i })).toHaveAttribute('href', '/refer/track?code=GAER-ABCD-2345')
    expect(screen.getByRole('button', { name: /copy number/i })).toBeInTheDocument()
  })

  it('surfaces a server-side validation error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Tell us where it happened' }), { status: 400 })),
    )
    render(<IntakeForm initialFor="self" />)
    await userEvent.type(screen.getByLabelText(/what happened/i), STORY)
    await userEvent.type(screen.getByLabelText(/where did it happen/i), 'Delhi')
    await userEvent.type(screen.getByLabelText(/how can a lawyer reach you/i), 'a@example.com')
    await userEvent.click(screen.getByRole('button', { name: /send to our lawyers/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/tell us where it happened/i)
  })
})

describe('ResponseIntakeForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('requires what is happening and where', async () => {
    render(<ResponseIntakeForm />)
    await userEvent.click(screen.getByRole('button', { name: /send for urgent review/i }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/what is happening/i)
    expect(alert).toHaveTextContent(/where it is happening/i)
  })

  async function fillAndSend(contact: string) {
    await userEvent.type(screen.getByLabelText(/what is happening/i), 'Imminent eviction of 50 families.')
    await userEvent.type(screen.getByLabelText(/^where\?/i), 'Dwarka')
    if (contact) await userEvent.type(screen.getByLabelText(/phone number or email/i), contact)
    await userEvent.click(screen.getByRole('button', { name: /send for urgent review/i }))
  }

  it('says a lawyer will reach the person when a contact was given', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'r1' }), { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<ResponseIntakeForm />)
    await fillAndSend('9876543210')

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/response-intake',
        expect.objectContaining({ method: 'POST', body: expect.stringContaining('"where":"Dwarka"') }),
      ),
    )
    expect(await screen.findByText(/a lawyer will reach you on the contact you gave/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '112' })).toHaveAttribute('href', 'tel:112')
    expect(screen.getByRole('link', { name: '15100' })).toHaveAttribute('href', 'tel:15100')
    expect(screen.queryByText(/silence/i)).not.toBeInTheDocument()
  })

  it('is honest when no contact was given', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'r2' }), { status: 201 })))
    render(<ResponseIntakeForm />)
    await fillAndSend('')
    expect(await screen.findByText(/you did not leave a contact, so we cannot reach you/i)).toBeInTheDocument()
    expect(screen.queryByText(/a lawyer will reach you/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '112' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '15100' })).toBeInTheDocument()
  })
})
