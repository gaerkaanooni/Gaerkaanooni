import type { PrismaClient } from '@prisma/client'

/** Unconfusable alphabet — no 0/O, 1/I, or symbols. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/**
 * A public docket number for a referral: `GAER-XXXX-XXXX`. Eight letters drawn
 * from an alphabet with no look-alike characters, so it survives a phone call
 * and a shaky photo.
 */
export function generateReferralTrackingCode(random: () => number = Math.random): string {
  const four = () =>
    Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('')
  return `GAER-${four()}-${four()}`
}

/** Normalize user-typed codes: case, dashes and spaces are all optional. */
export function normalizeReferralTrackingCode(input: string): string {
  const stripped = input.replace(/[^A-Z0-9]/gi, '').toUpperCase()
  if (stripped.length !== 12 || !stripped.startsWith('GAER')) return ''
  return `GAER-${stripped.slice(4, 8)}-${stripped.slice(8, 12)}`
}

export interface ReferralRow {
  id: string
  referredFor: string
  category: string | null
  matter: string
  region: string | null
  contact: string | null
  referrer: string | null
  referrerContact: string | null
  contactConsented: boolean
  trackingCode: string | null
  status: string
  createdAt: Date
}

export interface CreateReferralInput {
  referredFor: string
  category?: string | null
  matter: string
  region?: string | null
  contact?: string | null
  referrer?: string | null
  referrerContact?: string | null
  contactConsented?: boolean
}

/** Create a referral. `contact` is only stored when the person consented. */
export async function createReferral(
  db: PrismaClient,
  input: CreateReferralInput,
  trackingCode: string = generateReferralTrackingCode(),
): Promise<ReferralRow> {
  const row = await db.referral.create({
    data: {
      referredFor: input.referredFor.trim(),
      category: (input.category as never) ?? null,
      matter: input.matter.trim(),
      region: input.region?.trim() || null,
      contact: input.contactConsented ? (input.contact?.trim() || null) : null,
      referrer: input.referrer?.trim() || null,
      referrerContact: input.referrerContact?.trim() || null,
      contactConsented: Boolean(input.contactConsented),
      trackingCode,
    },
  })
  return mapRow(row)
}

/**
 * Public progress check by docket number. Returns ONLY the triage status and
 * when the referral was made — never the person's name, matter, contact or
 * region. That is the whole privacy contract of referral tracking.
 */
export async function getByTrackingCode(
  db: PrismaClient,
  trackingCode: string,
): Promise<{ status: string; createdAt: Date } | null> {
  const row = await db.referral
    .findUnique({ where: { trackingCode } })
    .catch(() => null)
  if (!row) return null
  return { status: row.status, createdAt: row.createdAt }
}

export async function listReferrals(db: PrismaClient): Promise<ReferralRow[]> {
  const rows = await db.referral.findMany({ orderBy: { createdAt: 'desc' } })
  return rows.map(mapRow)
}

export async function updateReferralStatus(
  db: PrismaClient,
  id: string,
  status: 'NEW' | 'CONTACTED' | 'ASSISTED' | 'CLOSED',
): Promise<ReferralRow | null> {
  const row = await db.referral.update({ where: { id }, data: { status } }).catch(() => null)
  return row ? mapRow(row) : null
}

function mapRow(row: {
  id: string
  referredFor: string
  category: string | null
  matter: string
  region: string | null
  contact: string | null
  referrer: string | null
  referrerContact: string | null
  contactConsented: boolean
  trackingCode: string | null
  status: string
  createdAt: Date
}): ReferralRow {
  return {
    id: row.id,
    referredFor: row.referredFor,
    category: row.category,
    matter: row.matter,
    region: row.region,
    contact: row.contact,
    referrer: row.referrer,
    referrerContact: row.referrerContact,
    contactConsented: row.contactConsented,
    trackingCode: row.trackingCode,
    status: row.status,
    createdAt: row.createdAt,
  }
}
