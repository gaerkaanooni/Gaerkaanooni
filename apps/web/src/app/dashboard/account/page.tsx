import Link from 'next/link'
import { redirect } from 'next/navigation'
import { canPerform, type Role } from '@pil/domain'
import { getStaffSession } from '@/lib/auth-session'
import ChangePasswordForm from '@/components/ChangePasswordForm'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your account' }

const ROLE_LABEL: Record<string, string> = { ADMIN: 'Administrator', LAWYER: 'Lawyer', INTERN: 'Intern' }

export default async function AccountPage() {
  const session = await getStaffSession()
  if (!session || !canPerform(session.role as Role, 'dashboard.view')) redirect('/login/staff')

  return (
    <main className="narrow">
      <p className="detail-category">Staff · your account</p>
      <h1>Your account</h1>
      <dl className="ledger-totals">
        <div>
          <dt>Name</dt>
          <dd>{session.name ?? 'Not set'}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{session.email}</dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>{ROLE_LABEL[session.role] ?? session.role}</dd>
        </div>
      </dl>
      <section className="staff-panel">
        <h2>Change your password</h2>
        <p>If you were given a one-time password, change it now.</p>
        <ChangePasswordForm />
      </section>
      <p>
        <Link href="/dashboard">← Back to dashboard</Link>
      </p>
    </main>
  )
}
