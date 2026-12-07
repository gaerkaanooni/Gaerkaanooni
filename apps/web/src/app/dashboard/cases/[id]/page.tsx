import { redirect } from 'next/navigation'
import { getStaffSession } from '@/lib/auth-session'
import { canPerform, type Role } from '@pil/domain'
import { getCaseLedger, getCourtTrail, prisma } from '@pil/db'
import CaseDocuments from '@/components/CaseDocuments'
import CaseProgressPanel from '@/components/CaseProgressPanel'
import DisbursementPanel from '@/components/DisbursementPanel'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }> }

export default async function CaseDocumentsPage({ params }: Props) {
  const session = await getStaffSession()
  if (!session || !canPerform(session.role as Role, 'case.update')) {
    redirect('/dashboard')
  }

  const { id } = await params
  const caseRec = await prisma.case.findUnique({
    where: { id },
    select: { id: true, title: true, stage: true, entryType: true },
  })
  if (!caseRec) redirect('/dashboard')

  const role = session.role as Role
  const isFunded = caseRec.entryType === 'FUNDED'
  const canDisburse = isFunded && canPerform(role, 'case.disburse')
  const trail = isFunded ? await getCourtTrail(prisma, caseRec.id) : null
  const ledger = canDisburse ? await getCaseLedger(prisma, caseRec.id) : null
  const payees = ledger
    ? await prisma.disbursement.findMany({ where: { caseId: caseRec.id }, select: { id: true, payee: true } })
    : []
  const payeeById = new Map(payees.map((p) => [p.id, p.payee]))

  return (
    <main className="narrow">
      <p className="detail-category reveal">Staff · case file</p>
      <h1>{caseRec.title}</h1>
      <p className="lede">
        Progress through court, money released, and confidential filings for this matter. Files live
        in private storage; only signed-in staff can list or download them.
      </p>
      {trail && (
        <CaseProgressPanel
          caseId={caseRec.id}
          canAdvance={canPerform(role, 'case.advance')}
          trail={{
            stage: trail.stage,
            courtName: trail.courtName,
            filingRef: trail.filingRef,
            filedAt: trail.filedAt?.toISOString() ?? null,
            resolvedAt: trail.resolvedAt?.toISOString() ?? null,
            outcomeSummary: trail.outcomeSummary,
            counsel: trail.counsel,
          }}
        />
      )}
      {ledger && (
        <DisbursementPanel
          caseId={caseRec.id}
          stage={caseRec.stage}
          ledger={{
            netRaisedPaise: ledger.netRaisedPaise,
            disbursedPaise: ledger.disbursedPaise,
            sweptToFundPaise: ledger.sweptToFundPaise,
            balancePaise: ledger.balancePaise,
            disbursements: ledger.disbursements.map((d) => ({
              ...d,
              payee: payeeById.get(d.id) ?? null,
              createdAt: d.createdAt.toISOString(),
            })),
          }}
        />
      )}
      <h2>Documents</h2>
      <CaseDocuments caseId={caseRec.id} />
      <p style={{ marginTop: 24 }}>
        <a href="/dashboard" className="link">
          ← Back to dashboard
        </a>
      </p>
    </main>
  )
}
