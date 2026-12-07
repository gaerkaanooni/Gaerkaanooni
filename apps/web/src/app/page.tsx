import { listPublicCampaigns, prisma } from '@pil/db'
import CampaignList from '@/components/CampaignList'
import HowItWorks from '@/components/HowItWorks'
import LandingBanner from '@/components/LandingBanner'
import FAQ from '@/components/FAQ'

const PAISE = 100

export default async function Home() {
  const campaigns = await listPublicCampaigns(prisma)

  const live = campaigns.filter((c) => c.stage === 'LIVE')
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
          <p className="kicker">Legal matters, funded by the public</p>
          <p className="kicker kicker-sub">
            Screened by lawyers · only charged if the goal is met · refunded if it isn't · docket №{' '}
            {String(campaigns.length).padStart(4, '0')}
          </p>
          <h1>Gaerkaanooni</h1>
          <p className="lede">
            Going to court is expensive — and the cost of a lawyer decides who gets heard. Pledge what you can to a
            case you believe in. You are only charged if it reaches its goal; if it doesn't, every backer is refunded
            in full.
          </p>
          <div className="cta-row">
            <a href="/login" className="button">
              Support a case
            </a>
            <a href="/submit" className="button ghost">
              Submit a case
            </a>
            <a href="#docket" className="button ghost">
              Explore the docket
            </a>
          </div>
        <div className="rule" />
        <div className="stat-strip">
          <div className="stat">
            <span className="n">{campaigns.length}</span>
            <span className="l">open matters</span>
          </div>
          <div className="stat">
            <span className="n">{live.length}</span>
            <span className="l">live &amp; funding</span>
          </div>
          <div className="stat">
            <span className="n">{inr}</span>
            <span className="l">committed</span>
          </div>
          <div className="stat">
            <span className="n">{supporters + backers}</span>
            <span className="l">citizens engaged</span>
          </div>
        </div>
      </section>

      <div className="section-head reveal d1">
        <span className="no">§ I</span>
        <h2>The docket</h2>
        <span className="line" />
      </div>

      <span id="docket" className="anchor" />
      <CampaignList campaigns={campaigns} />

      <HowItWorks />

      <div className="section-head reveal d1">
        <span className="no">§ IV</span>
        <h2>Help someone else be heard</h2>
        <span className="line" />
      </div>
      <div className="principles">
        <div className="principle reveal d1">
          <span className="step-no">REFER</span>
          <h3>Know someone facing an injustice?</h3>
          <p>
            Put their matter before our lawyers — even anonymously. The person is never labelled by their
            circumstances, and their contact is stored only if they choose to be reached.
          </p>
          <a href="/refer" className="button ghost" style={{ marginTop: 12 }}>
            Refer their matter →
          </a>
        </div>
        <div className="principle reveal d2">
          <span className="step-no">TRACK</span>
          <h3>Already referred someone?</h3>
          <p>
            Your docket number shows how far the matter has travelled — received, reached out, assisted. No account,
            no names; the number tracks the matter, never the person.
          </p>
          <a href="/refer/track" className="button ghost" style={{ marginTop: 12 }}>
            Track a referral →
          </a>
        </div>
      </div>

      <FAQ />

      <div className="about-teaser reveal">
        <p className="kicker">The founding story</p>
        <h2>Why Gaerkaanooni exists</h2>
        <p>
          Courts are meant to be the last defence — but good lawyering is expensive, and too many people never get a
          fair hearing simply because they cannot afford one. We are building a different kind of funder: the public,
          organised with rigour, for the legal matters that need it most.
        </p>
        <a href="/about" className="button">
          Read the full story →
        </a>
      </div>
      </main>
    </>
  )
}
