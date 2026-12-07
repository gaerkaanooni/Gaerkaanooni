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
import { isClosing, matterNo } from '@/lib/matter'
import CourtTrail from '@/components/CourtTrail'
import CaseLedger from '@/components/CaseLedger'

const PUBLIC_STAGES = ['LIVE', 'FUNDED', 'DISPATCHED', 'ASSIGNED', 'FILED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const ACCEPTING_BACKS = ['LIVE', 'FUNDED', 'DISPATCHED']

function Description({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <div className="description">
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim().length > 0)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </div>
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

  return (
    <main>
      <ViewCampaignTracker campaignId={campaign.id} />
      <p className="detail-category reveal">
        {campaign.category.toLowerCase()} case · {campaign.region ? `${campaign.region} · ` : ''}matter №{' '}
        {matterNo(campaign.id)}
      </p>
      <div className="detail-file reveal d1">
        <span className="stamp" aria-hidden="true">
          {closing ? 'CLOSING' : campaign.stage.replace(/_/g, ' ')}
        </span>
        <h1>{campaign.title}</h1>
        <p className="summary">{campaign.summary}</p>
        <Description text={campaign.description} />
        {campaign.deadlineAt && <Countdown deadlineAt={campaign.deadlineAt} closing={closing} />}
        {campaign.entryType === 'DISPATCHED' ? (
          <p className="funding-figures response-funded">
            <span className="stage stage-urgent">URGENT</span> <span>Funded from the response fund</span>
          </p>
        ) : closing ? null : (
          <FundingProgress raisedPaise={campaign.raisedPaise} goalPaise={campaign.goalAmountPaise} />
        )}
        <p className="detail-supporters">
          {campaign.backerCount} backer{campaign.backerCount === 1 ? '' : 's'} · {campaign.supporterCount} supporter
          {campaign.supporterCount === 1 ? '' : 's'}
        </p>
        <ShareRow title={campaign.title} url={shareUrl} />
      </div>
      {ACCEPTING_BACKS.includes(campaign.stage) && !closing && !deadlinePassed && (
        <>
          <TrustStrip />
          <BackForm campaignId={campaign.id} mode={paymentsMode()} />
          <div className="follow-block">
            <FollowButton campaignId={campaign.id} />
          </div>
        </>
      )}
      <CourtTrail trail={trail} />
      {isFunded && <CaseLedger ledger={ledger} />}
      <h2>Updates</h2>
      <UpdateFeed updates={campaign.updates} />
    </main>
  )
}
