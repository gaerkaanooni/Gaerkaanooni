import { notFound } from 'next/navigation'
import { getCaseLedger, getCourtTrail, getPublicCampaign, prisma } from '@pil/db'
import FundingProgress from '@/components/FundingProgress'
import Countdown from '@/components/Countdown'
import UpdateFeed from '@/components/UpdateFeed'
import BackForm from '@/components/BackForm'
import { paymentsMode } from '@/lib/payments'
import FollowButton from '@/components/FollowButton'
import ViewCampaignTracker from '@/components/ViewCampaignTracker'
import TrustStrip from '@/components/TrustStrip'
import ShareRow from '@/components/ShareRow'
import { isClosing } from '@/lib/matter'
import { formatMatterNo, stageGuide } from '@pil/domain'
import { CATEGORY_LABELS } from '@/lib/categoryLabels'
import StageExplainer from '@/components/StageExplainer'
import MatterRoad from '@/components/MatterRoad'
import MoneyPlan from '@/components/MoneyPlan'
import StickyBack from '@/components/StickyBack'
import CourtTrail from '@/components/CourtTrail'
import CaseLedger from '@/components/CaseLedger'

const PUBLIC_STAGES = ['LIVE', 'FUNDED', 'DISPATCHED', 'ASSIGNED', 'FILED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const ACCEPTING_BACKS = ['LIVE', 'FUNDED', 'DISPATCHED']

function Description({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <section className="description" aria-labelledby="story-heading">
      <h2 id="story-heading">What happened</h2>
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim().length > 0)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </section>
  )
}

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const campaign = await getPublicCampaign(prisma, id)
  if (!campaign || !campaign.publishedAt || !PUBLIC_STAGES.includes(campaign.stage)) notFound()
  const isFunded = campaign.entryType === 'FUNDED'
  const [trail, ledger] = await Promise.all([
    getCourtTrail(prisma, campaign.id),
    isFunded ? getCaseLedger(prisma, campaign.id) : Promise.resolve(null),
  ])

  const closing = isClosing(campaign)
  // Funding closes at the deadline, whether or not the goal was met.
  const deadlinePassed = campaign.deadlineAt !== null && new Date(campaign.deadlineAt).getTime() <= Date.now()
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ?? ''
  const shareUrl = `${siteUrl}/campaigns/${campaign.id}`

  const mode = paymentsMode()
  const comingSoon = mode === 'disabled'
  const pledgeOpen = ACCEPTING_BACKS.includes(campaign.stage) && !closing && !deadlinePassed
  const stampLabel = closing ? 'Closing' : stageGuide(campaign.entryType, campaign.stage).label

  return (
    <main>
      <ViewCampaignTracker campaignId={campaign.id} />
      <p className="detail-category reveal">
        {CATEGORY_LABELS[campaign.category] ?? 'Other'} · {campaign.region ? `${campaign.region} · ` : ''}
        {formatMatterNo(campaign.matterNo)}
      </p>
      <div className="detail-file reveal d1">
        <span className="stamp" aria-hidden="true">
          {stampLabel}
        </span>
        <h1>{campaign.title}</h1>
        <p className="summary">{campaign.summary}</p>
      </div>
      <StageExplainer entryType={campaign.entryType} stage={campaign.stage} closing={closing} />
      <MatterRoad entryType={campaign.entryType} stage={campaign.stage} />
      <div className="funding-block">
        {campaign.deadlineAt && <Countdown deadlineAt={campaign.deadlineAt} closing={closing} />}
        {campaign.entryType === 'DISPATCHED' ? (
          <p className="funding-figures response-funded">
            <span className="stage stage-urgent">Urgent</span> <span>Funded from the response fund</span>
          </p>
        ) : closing ? null : (
          <FundingProgress raisedPaise={campaign.raisedPaise} goalPaise={campaign.goalAmountPaise} />
        )}
        <p className="detail-supporters">
          {campaign.backerCount} backer{campaign.backerCount === 1 ? '' : 's'} · {campaign.supporterCount} supporter
          {campaign.supporterCount === 1 ? '' : 's'}
        </p>
      </div>
      {pledgeOpen && (
        <section id="back-panel" className="back-panel" aria-labelledby="back-heading" tabIndex={-1}>
          <h2 id="back-heading">{comingSoon ? 'Follow this matter' : 'Back this matter'}</h2>
          <BackForm campaignId={campaign.id} mode={mode} />
          <TrustStrip />
          <FollowButton campaignId={campaign.id} />
        </section>
      )}
      {isFunded && <MoneyPlan />}
      <Description text={campaign.description} />
      <CourtTrail trail={trail} />
      {isFunded && <CaseLedger ledger={ledger} />}
      <ShareRow title={campaign.title} url={shareUrl} />
      <section className="updates" aria-labelledby="updates-heading">
        <h2 id="updates-heading">Updates</h2>
        <UpdateFeed updates={campaign.updates} />
      </section>
      {pledgeOpen && (
        <StickyBack
          targetId="back-panel"
          raisedPaise={campaign.raisedPaise}
          goalPaise={campaign.goalAmountPaise}
          comingSoon={comingSoon}
        />
      )}
    </main>
  )
}
