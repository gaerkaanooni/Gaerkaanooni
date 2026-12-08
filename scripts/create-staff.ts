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
 */
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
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

  console.log(`${existing ? 'Updated' : 'Created'} ${email} (${name}) as ${role}.`)
  console.log(`Sign in at /login/staff with this one-time password: ${password}`)
  await prisma.$disconnect()
}

main().catch(async (err) => {
  console.error(err)
  await prisma.$disconnect()
  process.exit(1)
})
