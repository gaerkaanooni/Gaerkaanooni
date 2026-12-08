import type { Metadata } from 'next'
import IntakeForm from '@/components/IntakeForm'

export const metadata: Metadata = {
  title: 'Bring a matter',
}

// Allow /submit and /submit?for=other (the consolidated intake page).
export default async function SubmitPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const forWhom = params.for === 'other' ? 'other' : 'self'

  return (
    <main>
      <section className="hero reveal">
        <p className="kicker">It costs nothing to ask</p>
        <h1>{forWhom === 'other' ? 'Speak up for someone else' : 'Bring a matter'}</h1>
        <p className="lede">
          Tell us what happened. A volunteer lawyer will read it. You do not need a lawyer, money or documents to
          start.
        </p>
      </section>

      <div className="narrow">
        {forWhom === 'other' && (
          <>
            <p className="refer-privacy reveal d2">
              Privacy is the point of this page. The person you are helping is never labeled by their circumstances,
              and their contact is only stored once they have chosen to be reached.
            </p>
          </>
        )}
        <IntakeForm initialFor={forWhom} key={forWhom} />
      </div>
    </main>
  )
}
