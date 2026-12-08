// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getStaffSession } from './auth-session'
import { createPublicSessionToken } from './public-auth'

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'body.c2ln' }) }),
}))
vi.mock('@pil/db', () => ({ prisma: {} }))
vi.mock('./supabase/env', () => ({ isSupabaseConfigured: () => false }))

afterEach(() => vi.unstubAllEnvs())

function unset() {
  vi.stubEnv('AUTH_SECRET', '')
  vi.stubEnv('PUBLIC_SESSION_SECRET', '')
}

describe('staff session secret', () => {
  it('throws in production when no secret is configured', async () => {
    unset()
    vi.stubEnv('NODE_ENV', 'production')
    await expect(getStaffSession()).rejects.toThrow('AUTH_SECRET is not set')
  })

  it('does not throw outside production', async () => {
    unset()
    vi.stubEnv('NODE_ENV', 'test')
    await expect(getStaffSession()).resolves.toBeNull()
  })
})

describe('public session secret', () => {
  it('throws in production when no secret is configured', () => {
    unset()
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => createPublicSessionToken({ id: 'u', email: 'a@b.c' } as never)).toThrow('AUTH_SECRET is not set')
  })

  it('signs with the configured secret in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('AUTH_SECRET', 'real-secret')
    expect(createPublicSessionToken({ id: 'u', email: 'a@b.c' } as never)).toContain('.')
  })

  it('keeps the dev fallback outside production', () => {
    unset()
    vi.stubEnv('NODE_ENV', 'test')
    expect(createPublicSessionToken({ id: 'u', email: 'a@b.c' } as never)).toContain('.')
  })
})
