import { redirect } from 'next/navigation'
import { getStaffSession } from '@/lib/auth-session'
import { canPerform, type Role } from '@pil/domain'
import { getAnalytics, getCaseList, getFinancialSummary, getVolunteerDirectory, prisma } from '@pil/db'
import CaseTable from '@/components/CaseTable'
import VolunteerDirectory from '@/components/VolunteerDirectory'
import FinancialSummaryCard from '@/components/FinancialSummaryCard'
import DashboardKpis, { type StageCounts } from '@/components/DashboardKpis'
import ReferralsList from '@/components/ReferralsList'
import LawyerApplicationsQueue from '@/components/LawyerApplicationsQueue'
import VolunteerRequestsQueue from '@/components/VolunteerRequestsQueue'
import AnalyticsPanel from '@/components/AnalyticsPanel'

export const dynamic = 'force-dynamic'

/**
 * The single ops console: KPIs, finances, cases, volunteers, intake queues —
 * and, for admins, the analytics readout (previously a separate /analytics
 * page). One page, one scroll, everything staff need day to day.
 */
export default async function DashboardPage() {
  const session = await getStaffSession()
  if (!session || !canPerform(session.role as Role, 'dashboard.view')) {
    redirect('/login/staff')
  }
  const isAdmin = canPerform(session.role as Role, 'finance.view')

  const [cases, volunteers, finances, stageGroups, analytics] = await Promise.all([
    getCaseList(prisma),
    getVolunteerDirectory(prisma),
    getFinancialSummary(prisma),
    prisma.case.groupBy({ by: ['stage'], _count: { _all: true } }),
    isAdmin ? getAnalytics(prisma) : Promise.resolve(null),
  ])

  const countFor = (stage: string) =>
    stageGroups.find((g) => g.stage === stage)?._count._all ?? 0
  const stages: StageCounts = {
    submitted: countFor('SUBMITTED'),
    live: countFor('LIVE'),
    funded: countFor('FUNDED'),
    resolved: countFor('RESOLVED'),
  }

  const sections = [
    { id: 'finances', label: 'Finances' },
    ...(analytics ? [{ id: 'analytics', label: 'Analytics' }] : []),
    { id: 'cases', label: 'Cases' },
    { id: 'volunteers', label: 'Volunteers' },
    { id: 'lawyer-applications', label: 'Lawyer applications' },
    { id: 'offers', label: 'Offers of help' },
    { id: 'referrals', label: 'Referrals' },
  ]

  return (
    <main className="ops">
      <header className="ops-head">
        <p className="detail-category">Staff</p>
        <h1>Operations dashboard</h1>
        <p className="muted">
          Signed in as {session.name ?? session.email}. <a href="/dashboard/account">Your account and password</a>
        </p>
      </header>
      <DashboardKpis finance={finances} stages={stages} />
      <div className="ops-jump" role="navigation" aria-label="Sections on this page">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`}>
            {s.label}
          </a>
        ))}
      </div>
      <section className="ops-section" id="finances" aria-labelledby="finances-h">
        <h2 id="finances-h">Finances</h2>
        <FinancialSummaryCard summary={finances} />
      </section>
      {analytics && (
        <section className="ops-section" id="analytics" aria-labelledby="analytics-h">
          <h2 id="analytics-h">Analytics</h2>
          <p className="section-lede">Pipeline totals, money, conversion and weekly activity across the platform.</p>
          <AnalyticsPanel analytics={analytics} />
        </section>
      )}
      <section className="ops-section" id="cases" aria-labelledby="cases-h">
        <h2 id="cases-h">Cases</h2>
        <CaseTable rows={cases} />
      </section>
      <section className="ops-section" id="volunteers" aria-labelledby="volunteers-h">
        <h2 id="volunteers-h">Volunteers</h2>
        <VolunteerDirectory volunteers={volunteers} />
      </section>
      <section className="ops-section" id="lawyer-applications" aria-labelledby="lawyer-applications-h">
        <h2 id="lawyer-applications-h">Lawyer applications</h2>
        <p className="section-lede">
          Practising lawyers asking to join the volunteer panel. Approval provisions their account
          and panel profile.
        </p>
        <LawyerApplicationsQueue />
      </section>
      <section className="ops-section" id="offers" aria-labelledby="offers-h">
        <h2 id="offers-h">Offers of help</h2>
        <p className="section-lede">
          Volunteers offering to take on a matter. Confirming checks their capacity first. A stale
          offer can never over-commit anyone.
        </p>
        <VolunteerRequestsQueue />
      </section>
      <section className="ops-section" id="referrals" aria-labelledby="referrals-h">
        <h2 id="referrals-h">Referrals</h2>
        <p className="section-lede">
          Matters brought forward on someone's behalf. Contact is only shown when the person consented.
        </p>
        <ReferralsList />
      </section>
    </main>
  )
}
