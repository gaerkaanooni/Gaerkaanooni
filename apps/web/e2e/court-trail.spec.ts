import { expect, test } from '@playwright/test'
import {
  backAndConfirm,
  createLiveCampaign,
  db,
  forceDeadlinePast,
  loginAsAdmin,
  loginAsPublic,
} from './helpers'

test.afterAll(async () => {
  await db.$disconnect()
})

test('a funded matter is taken to court and its money is accounted for in public', async ({ browser }) => {
  test.setTimeout(120_000)
  const stamp = Date.now()
  const title = `Court trail funded ${stamp}`
  const counselName = `Adv. Kavya Raman ${stamp}`
  const courtName = 'High Court of Delhi'
  const filingRef = `W.P.(C) ${stamp % 100000}/2026`
  const hearingNote = 'First hearing held; notice issued to the respondents.'
  const outcome = 'The court directed the board to stop the discharge within 90 days.'
  const payee = `Registrar Payee ${stamp}`
  const releaseNote = 'Court fee for the writ petition'

  // Staff creates the matter; an anonymous backer takes it past its ₹5,000 goal.
  const staffCtx = await browser.newContext()
  const staffPage = await staffCtx.newPage()
  const id = await createLiveCampaign(staffPage, title)
  await backAndConfirm(staffPage.request, id, 600_000) // ₹6,000 gross -> ₹5,700 net
  expect((await db.case.findUnique({ where: { id } }))?.stage).toBe('FUNDED')

  // Counsel as an approved volunteer request leaves it: an ACTIVE SUPPORT assignment.
  const user = await db.user.create({
    data: { email: `counsel-${stamp}@example.com`, name: counselName, role: 'LAWYER' },
  })
  const volunteer = await db.volunteer.create({ data: { userId: user.id, role: 'LAWYER', skills: [] } })
  const assignment = await db.assignment.create({
    data: { caseId: id, volunteerId: volunteer.id, kind: 'SUPPORT', status: 'ACTIVE' },
  })

  // createLiveCampaign signs in as staff@example.com, a LAWYER: it may advance a case but not release funds.
  expect((await db.user.findUnique({ where: { email: 'staff@example.com' } }))?.role).toBe('LAWYER')
  const forbidden = await staffPage.request.post(`/api/campaigns/${id}/disbursements`, {
    data: { category: 'COURT_FEE', amountRupees: '100', payee: 'X', note: 'Y' },
  })
  expect(forbidden.status()).toBe(403)
  await staffCtx.close()

  const adminCtx = await browser.newContext()
  const admin = await adminCtx.newPage()
  await loginAsAdmin(admin)
  // Wait for hydration: a click before React attaches handlers is lost.
  await admin.goto(`/dashboard/cases/${id}`, { waitUntil: 'networkidle' })
  const progress = admin.locator('section.staff-panel', { has: admin.getByRole('heading', { name: 'Case progress' }) })
  const money = admin.locator('section.staff-panel', { has: admin.getByRole('heading', { name: 'Money' }) })
  await expect(progress.locator('.stage')).toHaveText('Funded')

  await progress.getByRole('button', { name: 'Mark counsel assigned' }).click()
  await expect(progress.locator('.stage')).toHaveText('Lawyer assigned')
  await expect(progress).toContainText(counselName)
  expect((await db.assignment.findUnique({ where: { id: assignment.id } }))?.kind).toBe('PRIMARY')

  await progress.getByLabel('Court name').fill(courtName)
  await progress.getByLabel('Filing reference').fill(filingRef)
  await progress.getByRole('button', { name: 'Mark filed' }).click()
  await expect(progress.locator('.stage')).toHaveText('Filed in court')

  await progress.getByLabel(/note for the public update/i).fill(hearingNote)
  await progress.getByRole('button', { name: 'Mark hearings under way' }).click()
  await expect(progress.locator('.stage')).toHaveText('Hearings under way')

  await money.getByLabel('Category').selectOption('COURT_FEE')
  await money.getByLabel('Amount in rupees').fill('1200')
  await money.getByLabel('Payee', { exact: true }).fill(payee)
  await money.getByLabel(/^Note/).fill(releaseNote)
  await money.getByRole('button', { name: 'Record disbursement' }).click()
  await expect(money.locator('.doc-item')).toContainText('₹1,200')
  await expect(money.locator('.ledger-totals div', { hasText: 'Disbursed' })).toContainText('₹1,200')

  // Releasable before finalisation is min(goal, net) - disbursed = ₹5,000 - ₹1,200 = ₹3,800.
  const overBalance = await admin.request.post(`/api/campaigns/${id}/disbursements`, {
    data: { category: 'COURT_FEE', amountRupees: '5000', payee, note: 'Too much' },
  })
  expect(overBalance.status()).toBe(400)
  expect((await overBalance.json()).error).toMatch(/exceeds the available case balance/)

  await progress.getByLabel(/outcome summary/i).fill(outcome)
  await progress.getByRole('button', { name: 'Mark resolved' }).click()
  await expect(progress.locator('.stage')).toHaveText('Decided')
  await adminCtx.close()

  // Signed out: the public record.
  const publicCtx = await browser.newContext()
  const pub = await publicCtx.newPage()
  await pub.goto(`/campaigns/${id}`, { waitUntil: 'networkidle' })
  await expect(pub.locator('.detail-file .stamp')).toHaveText('Decided')
  await expect(pub.getByText(/sign out/i)).toHaveCount(0)

  const trail = pub.locator('section.court-trail')
  await expect(trail).toContainText(counselName)
  await expect(trail).toContainText(courtName)
  await expect(trail).toContainText(filingRef)
  await expect(trail).toContainText(outcome)

  const ledger = pub.locator('section.case-ledger')
  await expect(ledger.getByRole('heading', { name: 'Where the money stands' })).toBeVisible()
  await expect(ledger.locator('.ledger-totals div', { hasText: 'Reached this matter' })).toContainText('₹5,700')
  await expect(ledger.locator('.ledger-totals div', { hasText: 'Paid out so far' })).toContainText('₹1,200')
  // Not finalised: the ₹700 above the ₹5,000 goal is reserved until the deadline split,
  // so what is held is ₹5,700 - ₹700 reserved - ₹1,200 paid out = ₹3,800.
  await expect(ledger.locator('.ledger-totals div', { hasText: 'Raised above the goal' })).toContainText('₹700')
  await expect(ledger.locator('.ledger-totals div', { hasText: 'Held for this matter' })).toContainText('₹3,800')
  const releaseRow = ledger.locator('tbody tr')
  await expect(releaseRow).toHaveCount(1)
  await expect(releaseRow).toContainText('Court fee')
  await expect(releaseRow).toContainText('₹1,200')
  await expect(releaseRow).toContainText(releaseNote)

  // The payee is confidential: not in the rendered text nor in the serialized payload.
  await expect(pub.locator('body')).not.toContainText(payee)
  // On failure the surrounding markup is the diagnosis, so assert on the snippet.
  const html = await pub.content()
  const at = html.indexOf(payee)
  expect(at === -1 ? '' : html.slice(Math.max(0, at - 300), at + 100)).toBe('')

  const feed = pub.locator('ul.update-feed')
  for (const heading of ['Lawyer assigned', 'Filed in court', 'Hearings under way', 'Funds released', 'Matter resolved']) {
    await expect(feed.getByRole('heading', { name: heading })).toHaveCount(1)
  }
  await expect(feed).toContainText(filingRef)
  await expect(feed).toContainText(hearingNote)
  await expect(feed).toContainText(releaseNote)
  await publicCtx.close()
})

test('a missed campaign is settled and the backer sees the refund', async ({ browser }) => {
  test.setTimeout(120_000)
  const stamp = Date.now()
  const title = `Court trail missed ${stamp}`
  const email = `citizen-${stamp}@example.com`

  const staffCtx = await browser.newContext()
  const id = await createLiveCampaign(await staffCtx.newPage(), title)
  await staffCtx.close()

  // A signed-in citizen backs it below goal through the public form.
  const citizenCtx = await browser.newContext()
  const citizen = await citizenCtx.newPage()
  await loginAsPublic(citizen, email)
  await citizen.goto(`/campaigns/${id}`)
  await citizen.getByLabel(/or enter an amount/i).fill('1000')
  await citizen.getByRole('button', { name: 'Pledge ₹1,000' }).click()
  await citizen.getByRole('button', { name: /pay ₹1,000 securely/i }).click()
  await expect(citizen.getByText('Your pledge is recorded')).toBeVisible({ timeout: 15_000 })

  const contribution = await db.contribution.findFirstOrThrow({ where: { caseId: id } })
  expect(contribution.status).toBe('CAPTURED')
  expect(contribution.backerId).not.toBe('anonymous')
  expect((await db.case.findUnique({ where: { id } }))?.stage).toBe('LIVE')

  await citizen.goto('/my')
  const pledge = citizen.locator('li.pledge', { hasText: title })
  await expect(pledge.locator('.pledge-stamp')).toHaveText('PAID')

  // Deadline passes: funding closes on the page and in the API.
  await forceDeadlinePast(id)
  await citizen.goto(`/campaigns/${id}`)
  await expect(citizen.locator('.detail-file .stamp')).toHaveText('Closing')
  await expect(citizen.getByRole('button', { name: /pledge ₹|choose an amount/i })).toHaveCount(0)
  const lateBack = await citizen.request.post(`/api/campaigns/${id}/back`, {
    data: { grossAmountPaise: 100_000, gatewayFeePaise: 0 },
  })
  expect(lateBack.status()).toBe(400)

  // Admin settles from the case file.
  const adminCtx = await browser.newContext()
  const admin = await adminCtx.newPage()
  await loginAsAdmin(admin)
  await admin.goto(`/dashboard/cases/${id}`)
  await admin.getByRole('button', { name: 'Run deadline settlement' }).click()
  const result = admin.locator('pre.staff-json')
  await expect(result).toContainText('"refundedContributions":1')
  await expect(result).toContainText('"refundFailures":0')
  await adminCtx.close()

  expect((await db.case.findUnique({ where: { id } }))?.stage).toBe('CLOSED')
  const refunded = await db.contribution.findUniqueOrThrow({ where: { id: contribution.id } })
  expect(refunded.status).toBe('REFUNDED')
  expect(refunded.razorpayRefundId).toMatch(/^rfnd_stub_/)

  await citizen.goto('/my')
  await expect(citizen.locator('li.pledge', { hasText: title }).locator('.pledge-stamp')).toHaveText('REFUNDED')
  await citizenCtx.close()
})
