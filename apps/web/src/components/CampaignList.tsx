import Link from 'next/link'
import type { PublicCampaign } from '@pil/db'
import { formatMatterNo, stageGuide } from '@pil/domain'
import FundingProgress from '@/components/FundingProgress'
import Countdown from '@/components/Countdown'
import { isClosing } from '@/lib/matter'
import { CATEGORY_LABELS } from '@/lib/categoryLabels'

const STAGGER = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']

export default function CampaignList({ campaigns }: { campaigns: PublicCampaign[] }) {
  if (campaigns.length === 0) {
    return (
      <div className="docket-empty reveal">
        <p className="kicker">The docket</p>
        <h3>No matters are open right now</h3>
        <p>New matters are listed here once a lawyer has screened them.</p>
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
    <ul className="docket-list">
      {campaigns.map((c, i) => {
        const closing = isClosing(c, now)
        const label = closing ? 'Closing' : stageGuide(c.entryType, c.stage).label
        return (
          <li className={`campaign-card reveal ${STAGGER[i % STAGGER.length]}`} key={c.id}>
            <p className="case-no">
              <span>{formatMatterNo(c.matterNo)}</span>
              <span className={`stage stage-${closing ? 'closing' : c.stage.toLowerCase()}`}>{label}</span>
            </p>
            <p className="card-category">
              {CATEGORY_LABELS[c.category] ?? 'Other'}
              {c.region ? ` · ${c.region}` : ''}
            </p>
            <h2>
              <Link href={`/campaigns/${c.id}`} className="card-link">
                {c.title}
              </Link>
            </h2>
            <p className="summary">{c.summary}</p>
            {c.entryType === 'DISPATCHED' ? (
              <p className="funding response-funded">
                <span className="stage stage-urgent">Urgent</span> Funded from the response fund
              </p>
            ) : closing ? null : (
              <FundingProgress raisedPaise={c.raisedPaise} goalPaise={c.goalAmountPaise} />
            )}
            <p className="meta">
              <span>
                {c.backerCount} backer{c.backerCount === 1 ? '' : 's'}
              </span>
              {c.deadlineAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <Countdown deadlineAt={c.deadlineAt} closing={closing} />
                </>
              )}
            </p>
            <p className="card-cta" aria-hidden="true">
              Read this matter
            </p>
          </li>
        )
      })}
    </ul>
  )
}
