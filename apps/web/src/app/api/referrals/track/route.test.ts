// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { getByTrackingCodeMock, getMatterMock } = vi.hoisted(() => ({
  getByTrackingCodeMock: vi.fn(),
  getMatterMock: vi.fn(),
}))

vi.mock('@pil/db', () => ({
  prisma: {},
  getByTrackingCode: getByTrackingCodeMock,
  getMatterProgressByTrackingCode: getMatterMock,
  normalizeReferralTrackingCode: (s: string) => (/^GAER-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(s) ? s : ''),
}))

import { GET } from './route'

let n = 0
const lookup = (code: string) =>
  GET(new Request(`http://localhost/api/referrals/track?code=${code}`, { headers: { 'x-forwarded-for': `10.0.0.${++n}` } }))

describe('GET /api/referrals/track', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getByTrackingCodeMock.mockResolvedValue(null)
    getMatterMock.mockResolvedValue(null)
  })

  it('returns only status, createdAt, publicId and kind for a matter', async () => {
    getMatterMock.mockResolvedValue({
      status: 'LISTED',
      createdAt: new Date('2026-08-20T00:00:00Z'),
      publicId: 'case_1',
      // Anything extra a careless service might return must not reach the client.
      whatHappened: 'secret',
      contact: 'a@example.com',
    })
    const res = await lookup('GAER-ABCD-2345')
    expect(Object.keys(await res.json()).sort()).toEqual(['createdAt', 'kind', 'publicId', 'status'])
  })

  it('looks in referrals first and tags them', async () => {
    getByTrackingCodeMock.mockResolvedValue({ status: 'NEW', createdAt: new Date('2026-08-20T00:00:00Z') })
    const body = await (await lookup('GAER-ABCD-2345')).json()
    expect(body).toMatchObject({ kind: 'referral', found: true, status: 'NEW' })
    expect(getMatterMock).not.toHaveBeenCalled()
  })

  it('answers an unknown code with found: false and a bad code with 400', async () => {
    expect(await (await lookup('GAER-ABCD-2345')).json()).toEqual({ found: false })
    expect((await lookup('nope')).status).toBe(400)
  })
})
