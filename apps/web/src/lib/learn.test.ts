import { afterEach, describe, expect, it, vi } from 'vitest'
import { GUIDES, isGuidePublished, needsLegalReview, publishedGuides } from './learn'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('guide publication', () => {
  it('shows every guide outside production, drafts included', () => {
    vi.stubEnv('NODE_ENV', 'development')
    expect(publishedGuides()).toHaveLength(GUIDES.length)
  })

  it('hides legal guides in production until a lawyer has signed them off', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SHOW_DRAFT_GUIDES', '')
    for (const guide of GUIDES) {
      expect(isGuidePublished(guide)).toBe(guide.reviewed || !needsLegalReview(guide))
    }
    // The platform-process guide makes no legal claim and is always public.
    expect(publishedGuides().map((g) => g.slug)).toContain('how-a-matter-reaches-court')
    expect(publishedGuides().every((g) => !needsLegalReview(g))).toBe(true)
  })

  it('shows drafts in production only when SHOW_DRAFT_GUIDES is 1', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SHOW_DRAFT_GUIDES', '1')
    expect(publishedGuides()).toHaveLength(GUIDES.length)
  })
})
