// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

const { submitUrgentMock } = vi.hoisted(() => ({ submitUrgentMock: vi.fn() }))
vi.mock('@pil/db', () => ({ prisma: {}, submitUrgent: submitUrgentMock }))

import { POST } from './route'

const post = (data: unknown) =>
  POST(
    new Request('http://localhost/api/response-intake', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.2.0.1' },
      body: JSON.stringify(data),
    }),
  )

describe('POST /api/response-intake', () => {
  it('rejects a missing where with 400', async () => {
    const res = await post({ whatHappened: 'Demolition on Friday.' })
    expect(res.status).toBe(400)
    expect(submitUrgentMock).not.toHaveBeenCalled()
  })

  it('accepts what and where', async () => {
    submitUrgentMock.mockResolvedValue({ id: 'r1', stage: 'SUBMITTED' })
    const res = await post({ whatHappened: 'Demolition on Friday.', where: 'Dwarka' })
    expect(res.status).toBe(201)
  })
})
