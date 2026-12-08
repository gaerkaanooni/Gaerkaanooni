// @vitest-environment node
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const { settleMock } = vi.hoisted(() => ({ settleMock: vi.fn() }))

vi.mock('@pil/db', () => ({ prisma: {}, runDeadlineSettlement: settleMock }))
vi.mock('@/lib/payments', () => ({
  paymentsMode: () => (process.env.PAYMENTS_COMING_SOON === '1' ? 'disabled' : 'stub'),
  refundGateway: () => ({}),
}))

import { GET } from './route'

const call = (token?: string) =>
  GET(new Request('http://localhost/api/cron/settle', { headers: token ? { authorization: `Bearer ${token}` } : {} }))

const clean = { expired: [], refundedContributions: 0, refundFailures: 0, finalized: [], errors: [] }

describe('GET /api/cron/settle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    settleMock.mockResolvedValue(clean)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('refuses when no CRON_SECRET is configured', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await call('anything')).status).toBe(401)
    expect(settleMock).not.toHaveBeenCalled()
  })

  it('refuses a wrong bearer token', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    expect((await call('wrong')).status).toBe(401)
    expect((await call()).status).toBe(401)
    expect(settleMock).not.toHaveBeenCalled()
  })

  it('returns the skipped response when payments are disabled', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    vi.stubEnv('PAYMENTS_COMING_SOON', '1')
    const res = await call('s3cret')
    expect(await res.json()).toEqual({ skipped: true })
    expect(settleMock).not.toHaveBeenCalled()
  })

  it('returns 200 with the summary on a clean run', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    const res = await call('s3cret')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(clean)
  })

  it('returns 500 with the same body when refunds failed', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    const failed = { ...clean, refundFailures: 2 }
    settleMock.mockResolvedValue(failed)
    const res = await call('s3cret')
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual(failed)
  })

  it('returns 500 when a case errored', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    settleMock.mockResolvedValue({ ...clean, errors: [{ caseId: 'c1', message: 'boom' }] })
    expect((await call('s3cret')).status).toBe(500)
  })
})
