// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { submitMock, sessionMock } = vi.hoisted(() => ({ submitMock: vi.fn(), sessionMock: vi.fn() }))

vi.mock('@pil/db', () => ({ prisma: {}, submitCampaign: submitMock }))
vi.mock('@/lib/auth-session', () => ({ getStaffSession: sessionMock }))

import { POST } from './route'

let n = 0
const post = (data: unknown, ip = `10.1.0.${++n}`) =>
  POST(
    new Request('http://localhost/api/campaigns', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(data),
    }),
  )

const plain = {
  whatHappened: 'Our landlord locked the house and put our things outside.',
  where: 'Dwarka',
  affects: 'SELF',
  category: 'HOUSING',
  urgent: false,
  contact: '9876543210',
  isAnonymous: false,
}

describe('POST /api/campaigns', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionMock.mockResolvedValue(null)
    submitMock.mockResolvedValue({ id: 'c1', stage: 'SUBMITTED', trackingCode: 'GAER-ABCD-2345' })
  })

  it('accepts the plain payload and returns the reference number', async () => {
    const res = await post(plain)
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ id: 'c1', stage: 'SUBMITTED', trackingCode: 'GAER-ABCD-2345' })
    expect(submitMock.mock.calls[0]![1]).toMatchObject({ where: 'Dwarka', affects: 'SELF', urgent: false })
  })

  it('rejects a plain payload missing the place, a contact, or enough words', async () => {
    expect((await post({ ...plain, where: '' })).status).toBe(400)
    expect((await post({ ...plain, contact: '' })).status).toBe(400)
    expect((await post({ ...plain, whatHappened: 'Too short' })).status).toBe(400)
    expect((await post({ ...plain, affects: 'EVERYONE' })).status).toBe(400)
    expect(submitMock).not.toHaveBeenCalled()
  })

  it('still accepts the explicit legacy fields', async () => {
    const res = await post({ title: 'T', summary: 'S', whatHappened: 'Short.', category: 'OTHER', goalAmountPaise: 500000 })
    expect(res.status).toBe(201)
    expect(submitMock.mock.calls[0]![1]).toMatchObject({ title: 'T', goalAmountPaise: 500000 })
  })

  it('rate limits the public form at 6 a minute but not signed-in staff', async () => {
    const ip = '10.9.9.9'
    for (let i = 0; i < 6; i++) expect((await post(plain, ip)).status).toBe(201)
    expect((await post(plain, ip)).status).toBe(429)
    sessionMock.mockResolvedValue({ userId: 'u1' })
    expect((await post(plain, ip)).status).toBe(201)
  })
})
