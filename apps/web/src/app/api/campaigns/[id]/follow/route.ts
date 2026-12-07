import { NextResponse } from 'next/server'
import { followCase, prisma } from '@pil/db'
import { DomainError } from '@pil/domain'
import { getPublicUser } from '@/lib/public-auth'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params
    // Follows made while signed in are attributed to the citizen, so /my can
    // list the cases they are tracking.
    const user = await getPublicUser()
    await followCase(prisma, { caseId: id, userId: user?.id ?? 'anonymous' })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
