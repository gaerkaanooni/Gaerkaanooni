import Link from 'next/link'
import type { PublicCampaign } from '@pil/db'
import FundingProgress from '@/components/FundingProgress'
import Countdown from '@/components/Countdown'
import { isClosing, matterNo } from '@/lib/matter'

const STAGGER = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']

export default function CampaignList({ campaigns }: { campaigns: PublicCampaign[] }) {
  if (campaigns.length === 0) {
    return (
      <div className="docket-empty reveal">
        <p className="kicker">The docket is being prepared</p>
        <h3>No open matters right now</h3>
        <p>
          Screening and fundraising for the first matters is underway. If you know of a matter that deserves a hearing,
          or a person who needs help to reach one, you can start it today.
        </p>
        <div className="cta-row">
          <Link href="/submit" className="button">
            Bring a matter
          </Link>
        </div>
        <p className="muted" style={{ marginTop: 12, fontSize: '0.9rem' }}>
          It can be your own matter, or one you put forward for someone else.
        </p>
      </div>
    )
  }
  const now = new Date()
  return (
    <ul>
      {campaigns.map((c, i) => {
        const closing = isClosing(c, now)
        return (
          <li className={`campaign-card reveal ${STAGGER[i % STAGGER.length]}`} key={c.id}>
            <p className="case-no">
              <span>matter № {matterNo(c.id)}</span>
              {closing ? (
                <span className="stage stage-closing">CLOSING</span>
              ) : (
                <span className={`stage stage-${c.stage.toLowerCase()}`}>{c.stage.replace(/_/g, ' ')}</span>
              )}
            </p>
            <Link href={`/campaigns/${c.id}`}>
              <h2>{c.title}</h2>
            </Link>
            <p className="summary">{c.summary}</p>
            {c.entryType === 'DISPATCHED' ? (
              <p className="funding response-funded">
                <span className="stage stage-urgent">URGENT</span> Funded from the response fund
              </p>
            ) : closing ? null : (
              <FundingProgress raisedPaise={c.raisedPaise} goalPaise={c.goalAmountPaise} />
            )}
            <p className="meta">
              {c.region && <span>{c.region}</span>}
              <span>
                {c.supporterCount} supporter{c.supporterCount === 1 ? '' : 's'}
              </span>
              {c.deadlineAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <Countdown deadlineAt={c.deadlineAt} closing={closing} />
                </>
              )}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
