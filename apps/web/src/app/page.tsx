import { listPublicCampaigns, prisma } from '@pil/db'
import CampaignList from '@/components/CampaignList'
import HowItWorks from '@/components/HowItWorks'
import LandingBanner from '@/components/LandingBanner'
import FAQ from '@/components/FAQ'
import RightsStrip from '@/components/RightsStrip'
import { isClosing } from '@/lib/matter'
import { paymentsMode } from '@/lib/payments'

const PAISE = 100

export default async function Home() {
  const campaigns = await listPublicCampaigns(prisma)
  const comingSoon = paymentsMode() === 'disabled'

  const funding = campaigns.filter((c) => c.stage === 'LIVE' && !isClosing(c))
  const raisedPaise = campaigns.reduce((sum, c) => sum + c.raisedPaise, 0)
  const supporters = campaigns.reduce((sum, c) => sum + c.supporterCount, 0)
  const backers = campaigns.reduce((sum, c) => sum + c.backerCount, 0)

  const inr = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(raisedPaise / PAISE)

  return (
    <>
      <LandingBanner />
      <main>
        <section className="hero reveal">
          <p className="kicker">The citizen&rsquo;s court fund</p>
          <h1>
            They act <em>gaerkaanooni</em>. We go to court.
          </h1>
          <p className="gloss">
            gaerkaanooni (<span lang="hi">ग़ैरक़ानूनी</span>), adj.: unlawful.
          </p>
          <p className="lede">
            A fair hearing should not depend on what you can afford. Lawyers screen every matter. The public funds it.
            We follow it to judgment and publish where every rupee went.
          </p>
          <div className="cta-row">
            <a href="#docket" className="button">
              See open matters
            </a>
            <a href="/submit" className="button ghost">
              Bring a matter
            </a>
          </div>
          {comingSoon && (
            <p className="hero-urgent" role="note">
              Pledging opens soon. Online payments are being set up; until then you can follow a matter.
            </p>
          )}
          <p className="hero-urgent">
            Facing an eviction, demolition or detention right now? <a href="/response">Urgent help</a>
          </p>
        <div className="rule" />
        <div className="stat-strip">
          <div className="stat">
            <span className="n">{campaigns.length}</span>
            <span className="l">open matters</span>
          </div>
          <div className="stat">
            <span className="n">{funding.length}</span>
            <span className="l">funding now</span>
          </div>
          <div className="stat">
            <span className="n">{inr}</span>
            <span className="l">pledged</span>
          </div>
          <div className="stat">
            <span className="n">{supporters + backers}</span>
            <span className="l">people backing</span>
          </div>
        </div>
      </section>

      <section aria-labelledby="doors-heading" className="doors reveal">
        <h2 id="doors-heading">What do you need?</h2>
        <ul className="door-grid">
          <li>
            <a href="/#docket" className="door">
              <h3>I want to help</h3>
              <p>
                {comingSoon
                  ? 'See matters a lawyer has screened and follow one. Pledging opens soon.'
                  : 'See matters a lawyer has screened and back one. From ₹100.'}
              </p>
            </a>
          </li>
          <li>
            <a href="/submit" className="door">
              <h3>I need help</h3>
              <p>Tell us what happened. It costs nothing to ask, and you do not need a lawyer to start.</p>
            </a>
          </li>
          <li>
            <a href="/response" className="door door-urgent">
              <h3>It cannot wait</h3>
              <p>Eviction, demolition or detention in the next few days. Use urgent help.</p>
            </a>
          </li>
        </ul>
      </section>

      <div className="section-head reveal d1">
        <span className="no">§ I</span>
        <h2>The docket</h2>
        <span className="line" />
      </div>

      <span id="docket" className="anchor" />
      <CampaignList campaigns={campaigns} />

      <RightsStrip />

      <HowItWorks />

      <div className="section-head reveal d1">
        <span className="no">§ V</span>
        <h2>Speak up for someone else</h2>
        <span className="line" />
      </div>
      <div className="principles">
        <div className="principle reveal d1">
          <span className="step-no">REFER</span>
          <h3>Know someone who needs a hearing?</h3>
          <p>
            Tell our lawyers about their matter. You can stay anonymous. Their contact is kept only if they agree to
            be reached.
          </p>
          <a href="/refer" className="button ghost">
            Refer a matter
          </a>
        </div>
        <div className="principle reveal d2">
          <span className="step-no">TRACK</span>
          <h3>Already referred someone?</h3>
          <p>Your reference number shows how far the matter has moved. No account and no names.</p>
          <a href="/refer/track" className="button ghost">
            Track a referral
          </a>
        </div>
      </div>

      <FAQ comingSoon={comingSoon} />

      <div className="about-teaser reveal">
        <p className="kicker">The founding story</p>
        <h2>Why this exists</h2>
        <p>
          Courts are meant to be the last defence. Good lawyering is expensive, and too many people never get a fair
          hearing because they cannot afford one. We are building a different kind of funder: the public, organised
          with rigour, for the legal matters that need it most.
        </p>
        <a href="/about" className="button">
          Read the full story
        </a>
      </div>
      </main>
    </>
  )
}
