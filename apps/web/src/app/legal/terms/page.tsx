import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Terms',
}

export default function TermsPage() {
  return (
    <main>
      <section className="hero reveal">
        <p className="kicker">Terms</p>
        <h1>The deal, in plain language</h1>
        <p className="lede">
          Short version: you are charged when you pledge, refunded in full if the matter misses its goal, and we are a
          funding platform, not your law firm.
        </p>
      </section>

      <div className="prose reveal">
        <h3>Pledges &amp; refunds</h3>
        <ul>
          <li>You are charged at the time you pledge.</li>
          <li>
            If the matter does not reach its goal by the deadline, your full pledge is refunded to the original payment
            method, usually within 5 to 7 working days.
          </li>
          <li>
            5% covers the platform and payment processing. It is taken from the pledge and never added on top.
          </li>
          <li>Once a matter is funded, pledges are not refundable except where the law requires it.</li>
          <li>
            If a matter raises more than its goal, three quarters of the surplus stays with the matter and one quarter
            goes to the response fund.
          </li>
        </ul>

        <h3>Screening is not a guarantee</h3>
        <p>
          Volunteer lawyers screen every matter for merit and jurisdiction before it is funded. Screening means we
          believe it is worth a hearing. It does not promise an outcome, and litigation can be lost, withdrawn, or
          delayed.
        </p>

        <h3>We are not your lawyer</h3>
        <p>
          Gaerkaanooni funds litigation and publishes progress. It does not provide legal advice, and using the
          platform does not create a lawyer-client relationship. If a funded matter is assigned a lawyer, that
          relationship is between you and them.
        </p>

        <h3>Urgent matters</h3>
        <p>
          The response fund exists for time-critical harms. We assess urgency and available funds and may decline a
          request we cannot responsibly act on. A decline is not a judgment about the person or the matter.
        </p>

        <h3>Conduct</h3>
        <p>
          Do not submit matters you know to be false, and do not refer someone who has not agreed to be contacted.
          We may remove content or accounts that abuse the platform or the people on it.
        </p>
      </div>
    </main>
  )
}
