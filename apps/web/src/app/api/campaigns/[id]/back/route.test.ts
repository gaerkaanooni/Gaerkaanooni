// @vitest-environment node
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const { backMock } = vi.hoisted(() => ({ backMock: vi.fn() }))

vi.mock('@pil/db', () => ({ prisma: {}, backCase: backMock }))
vi.mock('@/lib/public-auth', () => ({ getPublicUser: vi.fn().mockResolvedValue(null) }))

import { POST } from './route'

let n = 0
const post = (data: unknown) =>
  POST(
    new Request('http://localhost/api/campaigns/c1/back', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.0.${++n}` },
      body: JSON.stringify(data),
    }),
    { params: Promise.resolve({ id: 'c1' }) },
  )

describe('POST /api/campaigns/[id]/back', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.unstubAllEnvs())

  it('returns 503 and creates no contribution when pledging is coming soon', async () => {
    vi.stubEnv('PAYMENTS_COMING_SOON', '1')
    const res = await post({ grossAmountPaise: 50_000 })
    expect(res.status).toBe(503)
    expect(backMock).not.toHaveBeenCalled()
  })

  it('rejects amounts below the minimum and above the maximum', async () => {
    expect((await post({ grossAmountPaise: 9_999 })).status).toBe(400)
    expect((await post({ grossAmountPaise: 5_00_000_00 + 1 })).status).toBe(400)
    expect(backMock).not.toHaveBeenCalled()
  })
})
