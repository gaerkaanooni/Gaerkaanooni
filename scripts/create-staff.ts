/**
 * Create a staff login on whatever DATABASE_URL points at (local or hosted).
 *
 * Usage:
 *   DATABASE_URL="<db>" npx tsx scripts/create-staff.ts <email> "<full name>" <role>
 *
 * Roles: ADMIN | LAWYER | INTERN
 *
 * Prints a one-time random password. Pass it to the person over a private
 * channel; it is not stored anywhere except as a hash. A LAWYER also gets a
 * volunteer record, which is what lets an admin assign them to a matter.
 * If the email already has an account, it is promoted and given a new password.
 *
 * Where sign-in runs on Supabase (NEXT_PUBLIC_SUPABASE_URL is set on the deployment),
 * the password lives in Supabase, not in this database. Pass NEXT_PUBLIC_SUPABASE_URL
 * and SUPABASE_SERVICE_ROLE_KEY as well and the script creates or updates that
 * account too. Without them it warns, because the login would not work there.
 */
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { createClient } from '@supabase/supabase-js'
import { prisma, setRole } from '@pil/db'

const [, , rawEmail, rawName, rawRole] = process.argv
const email = (rawEmail ?? '').trim().toLowerCase()
const name = (rawName ?? '').trim()
const role = (rawRole ?? '').trim().toUpperCase() as 'ADMIN' | 'LAWYER' | 'INTERN'
const VALID = ['ADMIN', 'LAWYER', 'INTERN']

async function main() {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || !VALID.includes(role)) {
    console.error('Usage: DATABASE_URL=... npx tsx scripts/create-staff.ts <email> "<full name>" <role>')
    console.error('Valid roles: ' + VALID.join(', '))
    process.exit(1)
  }
  const password = randomBytes(12).toString('base64url')
  const passwordHash = await bcrypt.hash(password, 10)

  const existing = await prisma.user.findUnique({ where: { email } })
  const user = existing
    ? await prisma.user.update({ where: { id: existing.id }, data: { name, passwordHash } })
    : await prisma.user.create({ data: { email, name, passwordHash, role } })
  if (user.role !== role) await setRole(prisma, { userId: user.id, role, actorId: 'admin-script' })

  if (role === 'LAWYER') {
    const volunteer = await prisma.volunteer.findFirst({ where: { userId: user.id } })
    if (!volunteer) await prisma.volunteer.create({ data: { userId: user.id, role: 'LAWYER', skills: [] } })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (supabaseUrl && serviceKey) {
    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const created = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    })
    if (created.error) {
      // Most likely the account exists already: find it and set the new password.
      let found: string | null = null
      for (let page = 1; page <= 50 && !found; page++) {
        const list = await supabase.auth.admin.listUsers({ page, perPage: 200 })
        if (list.error) throw new Error(`Supabase: ${list.error.message}`)
        found = list.data.users.find((u) => u.email?.toLowerCase() === email)?.id ?? null
        if (list.data.users.length < 200) break
      }
      if (!found) throw new Error(`Supabase: ${created.error.message}`)
      const updated = await supabase.auth.admin.updateUserById(found, { password, user_metadata: { full_name: name } })
      if (updated.error) throw new Error(`Supabase: ${updated.error.message}`)
      console.log('Supabase sign-in account updated.')
    } else {
      console.log('Supabase sign-in account created.')
    }
  } else {
    console.warn(
      'No Supabase keys given: the password was set in this database only. That is enough for local development.\n' +
        'If the deployment signs in through Supabase, rerun with NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
    )
  }

  console.log(`${existing ? 'Updated' : 'Created'} ${email} (${name}) as ${role}.`)
  console.log(`Sign in at /login/staff with this one-time password: ${password}`)
  console.log('They should change it straight away at /dashboard/account.')
  await prisma.$disconnect()
}

main().catch(async (err) => {
  console.error(err)
  await prisma.$disconnect()
  process.exit(1)
})
