import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import LearnPage from '@/app/learn/page'
import GuidePage, { generateStaticParams } from '@/app/learn/[slug]/page'
import { GUIDES } from '@/lib/learn'
import Nav from '../Nav'

vi.mock('next/navigation', () => ({
  usePathname: () => '/learn',
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

describe('learn hub', () => {
  it('lists four guides and the glossary', () => {
    render(<LearnPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Know where you stand' })).toBeInTheDocument()
    expect(GUIDES).toHaveLength(4)
    for (const g of GUIDES) {
      expect(screen.getByRole('link', { name: new RegExp(g.title) })).toHaveAttribute('href', `/learn/${g.slug}`)
    }
    expect(screen.getByRole('heading', { name: 'Words you will see' })).toBeInTheDocument()
    expect(screen.getByText('Ledger')).toBeInTheDocument()
  })
})

describe('guide pages', () => {
  it('generates a param for every guide', () => {
    expect(generateStaticParams().map((p) => p.slug)).toEqual(GUIDES.map((g) => g.slug))
  })

  for (const g of GUIDES) {
    it(`${g.slug} shows sources, last-checked and the advice note`, async () => {
      render(await GuidePage({ params: Promise.resolve({ slug: g.slug }) }))
      expect(screen.getByRole('heading', { level: 1, name: g.title })).toBeInTheDocument()
      expect(screen.getByText('Last checked: 8 December 2026')).toBeInTheDocument()
      expect(
        screen.getByText(
          'This is general information, not legal advice. Laws and their exceptions vary. Speak to a lawyer about your own situation.',
        ),
      ).toBeInTheDocument()
      for (const s of g.sources) {
        const link = screen.getByRole('link', { name: new RegExp(s.label.replace(/[()]/g, '.')) })
        expect(link).toHaveAttribute('href', s.url)
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      }
      for (const a of g.actions) {
        expect(screen.getByRole('link', { name: a.label })).toHaveAttribute('href', a.href)
      }
    })
  }

  it.each(['if-your-home-faces-demolition', 'if-someone-is-arrested'])(
    '%s has a "do not apply" section',
    async (slug) => {
      render(await GuidePage({ params: Promise.resolve({ slug }) }))
      expect(screen.getByRole('heading', { level: 2, name: /do not apply/ })).toBeInTheDocument()
    },
  )

  it('guide A has a step per road stage', async () => {
    render(await GuidePage({ params: Promise.resolve({ slug: 'how-a-matter-reaches-court' }) }))
    expect(screen.getByRole('heading', { name: 'Screened by a lawyer' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How long does it take?' })).toBeInTheDocument()
  })

  it('shows the draft banner outside production', async () => {
    render(await GuidePage({ params: Promise.resolve({ slug: 'free-legal-aid' }) }))
    expect(screen.getByText('Draft: awaiting review by a practising lawyer')).toBeInTheDocument()
  })
})

describe('Nav', () => {
  it('has the new links, skip link and aria-current', () => {
    render(<Nav signedIn={false} />)
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    expect(within(nav).getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(within(nav).getByRole('link', { name: 'The docket' })).toHaveAttribute('href', '/#docket')
    expect(within(nav).getByRole('link', { name: 'Get help' })).toHaveAttribute('href', '/submit')
    expect(within(nav).getByRole('link', { name: 'Urgent help' })).toHaveAttribute('href', '/response')
    expect(within(nav).getByRole('link', { name: 'Learn' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'About' })).not.toHaveAttribute('aria-current')
  })
})
