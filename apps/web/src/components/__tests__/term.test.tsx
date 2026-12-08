import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Term from '../Term'

describe('Term', () => {
  it('toggles the definition and closes on Escape', async () => {
    const user = userEvent.setup()
    render(
      <p>
        An order called a <Term k="Stay">stay</Term> may apply.
      </p>,
    )
    const btn = screen.getByRole('button', { name: 'stay' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()

    await user.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent(/stops something from happening for now/)
    expect(btn).toHaveAttribute('aria-describedby', note.id)
    expect(screen.getByRole('link', { name: 'More words' })).toHaveAttribute('href', '/learn#words')

    await user.keyboard('{Escape}')
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('closes on an outside click', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <Term k="Stay">stay</Term>
        <button type="button">elsewhere</button>
      </div>,
    )
    await user.click(screen.getByRole('button', { name: 'stay' }))
    expect(screen.getByRole('note')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'elsewhere' }))
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })
})
