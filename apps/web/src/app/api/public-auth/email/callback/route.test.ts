import { afterEach, describe, expect, it, vi } from 'vitest'

const exchange = vi.fn()
const configured = vi.fn()
vi.mock('@/lib/supabase/auth', () => ({ exchangeGoogleCode: (code: string) => exchange(code) }))
vi.mock('@/lib/supabase/env', () => ({ isSupabaseConfigured: () => configured() }))

import { GET } from './route'

const BASE = 'https://example.test/api/public-auth/email/callback'

afterEach(() => {
  exchange.mockReset()
  configured.mockReset()
})

describe('email link callback', () => {
  it('signs the reader in and sends them home when the code exchanges', async () => {
    configured.mockReturnValue(true)
    exchange.mockResolvedValue({ id: 'u1', email: 'a@example.test' })
    const res = await GET(new Request(`${BASE}?code=abc`))
    expect(exchange).toHaveBeenCalledWith('abc')
    expect(res.headers.get('location')).toBe('https://example.test/')
  })

  it('sends the reader to sign-in with a note when the exchange fails', async () => {
    configured.mockReturnValue(true)
    exchange.mockResolvedValue(null)
    const res = await GET(new Request(`${BASE}?code=abc`))
    expect(res.headers.get('location')).toBe('https://example.test/login?auth_error=link')
  })

  it('does the same when the exchange throws or no code arrives', async () => {
    configured.mockReturnValue(true)
    exchange.mockRejectedValue(new Error('boom'))
    const thrown = await GET(new Request(`${BASE}?code=abc`))
    expect(thrown.headers.get('location')).toBe('https://example.test/login?auth_error=link')
    const missing = await GET(new Request(`${BASE}?error=access_denied`))
    expect(missing.headers.get('location')).toBe('https://example.test/login?auth_error=link')
  })
})
