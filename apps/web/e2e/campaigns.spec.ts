import { expect, test, type Page } from '@playwright/test'
import { db } from './helpers'

const validSubmission = {
  entryType: 'funded',
  title: 'River pollution in the Yamuna',
  summary: 'Untreated industrial discharge affecting downstream communities.',
  category: 'ENVIRONMENT',
  region: 'Delhi',
  goalAmountPaise: 500_000,
  deadlineAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  track: 'CAMPAIGN',
  whatHappened: 'Continuous discharge for 18 months.',
  applicantName: 'Asha Rao',
  contact: 'asha@example.com',
}

async function loginAsStaff(page: Page) {
  await page.goto('/login/staff')
  await page.getByLabel(/email/i).fill('staff@example.com')
  await page.getByLabel(/password/i).fill('staff-pass-123')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page.getByText(/sign out/i)).toBeVisible()
}

async function loginAsPublic(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel(/email address/i).fill(email)
  await page.getByRole('button', { name: /send me a code/i }).click()
  const devCode = await page.getByText(/your code is/i).locator('strong').textContent()
  await page.getByLabel(/6-digit code/i).fill(devCode ?? '')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page.getByText(/sign out/i)).toBeVisible()
}

async function createLiveCampaign(page: Page, title: string) {
  await loginAsStaff(page)
  const submit = await page.request.post('/api/campaigns', { data: { ...validSubmission, title } })
  expect(submit.status()).toBe(201)
  const { id } = await submit.json()
  await page.request.post(`/api/campaigns/${id}/screen`, {
    data: { decidedBy: 'lawyer_e2e', isEligible: true, reason: 'Eligible.' },
  })
  const publish = await page.request.post(`/api/campaigns/${id}/publish`, { data: { actorId: 'intern_e2e' } })
  expect(publish.ok()).toBe(true)
  return id
}

test('internal APIs reject unauthenticated callers', async ({ request }) => {
  const submit = await request.post('/api/campaigns', { data: validSubmission })
  expect(submit.status()).toBe(201)
  const { id } = await submit.json()

  const screen = await request.post(`/api/campaigns/${id}/screen`, {
    data: { decidedBy: 'lawyer_e2e', isEligible: true, reason: 'Eligible.' },
  })
  expect(screen.status()).toBe(403)
})

test('a submission can be screened, published, and listed end to end', async ({ page }) => {
  const id = await createLiveCampaign(page, 'End to end campaign')

  const list = await page.request.get('/api/campaigns')
  expect(list.ok()).toBe(true)
  const body = await list.json()
  expect(body.campaigns.some((c: { id: string }) => c.id === id)).toBe(true)
})

test('rejects a submission with missing required fields', async ({ request }) => {
  const res = await request.post('/api/campaigns', {
    data: { ...validSubmission, title: '   ' },
  })
  expect(res.status()).toBe(400)
  const body = await res.json()
  expect(body.error).toContain('title')
})

test('home page renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('They act gaerkaanooni. We go to court.')
})

test('health endpoint reports platform config', async ({ request }) => {
  const res = await request.get('/api/health')
  expect(res.ok()).toBe(true)
  const body = await res.json()
  expect(body.feePercent).toBe(5)
})

test('a live campaign renders its detail page with progress, countdown, and update feed', async ({ page }) => {
  const id = await createLiveCampaign(page, 'Detail page campaign')
  await page.request.post(`/api/campaigns/${id}/updates`, {
    data: { authorId: 'lawyer_e2e', title: 'Filed', body: 'The petition was filed this morning.' },
  })

  await page.goto(`/campaigns/${id}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Detail page campaign')
  await expect(page.getByText(/raised of/)).toBeVisible()
  await expect(page.getByText(/left/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Filed' })).toBeVisible()
})

test('a visitor can back and follow a live campaign from its page', async ({ page }) => {
  const id = await createLiveCampaign(page, 'Backable campaign')

  await page.goto(`/campaigns/${id}`)
  await page.getByLabel(/amount/i).fill('100')
  await page.getByRole('button', { name: /pledge ₹100/i }).click()
  await page.getByRole('button', { name: /pay ₹100 securely/i }).click()
  await expect(page.getByText(/thank you/i)).toBeVisible()

  await page.goto(`/campaigns/${id}`)
  await page.getByRole('button', { name: /follow/i }).click()
  await expect(page.getByText('Following')).toBeVisible()
})

test('a pledge is captured end to end and reflected in raised totals', async ({ page }) => {
  const id = await createLiveCampaign(page, 'Payments campaign')

  await page.goto(`/campaigns/${id}`)
  await page.getByLabel(/amount/i).fill('100')
  await page.getByRole('button', { name: /pledge ₹100/i }).click()
  await page.getByRole('button', { name: /pay ₹100 securely/i }).click()
  await expect(page.getByText(/thank you/i)).toBeVisible()

  await page.goto(`/campaigns/${id}`)
  await expect(page.getByLabel('Funding progress').getByText('₹95')).toBeVisible()
})

test.afterAll(async () => {
  await db.$disconnect()
})

async function bringMatter(page: Page, where: string): Promise<string> {
  await page.goto('/submit')
  await page.getByLabel(/what happened/i).fill('Our landlord has locked the house and put our things outside.')
  await page.getByLabel(/where did it happen/i).fill(where)
  await page.getByLabel(/how can a lawyer reach you/i).fill('9876543210')
  await page.getByRole('button', { name: /send to our lawyers/i }).click()
  await expect(page.getByText(/your matter is with our lawyers/i)).toBeVisible()
  const code = (await page.locator('.reference-number').textContent())?.trim() ?? ''
  expect(code).toMatch(/^GAER-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  return code
}

test('a visitor can bring a matter through the UI and check its progress', async ({ page }) => {
  const code = await bringMatter(page, 'Dwarka, Delhi')
  await page.locator('#main').getByRole('link', { name: /check progress/i }).click()
  // The link is a full page load: wait for it to finish so the form is hydrated before submitting.
  await page.waitForURL(/\/refer\/track\?code=/)
  await expect(page.getByLabel(/your reference number/i)).toHaveValue(code)
  await page.getByRole('button', { name: /check progress/i }).click()

  // A fresh matter is RECEIVED: every step is listed so the road ahead is visible, and only the first is current.
  const steps = page.locator('ol.track-steps > li')
  await expect(steps).toHaveCount(4)
  for (const label of ['Received', 'A lawyer is reviewing it', 'Accepted', 'Listed for funding']) {
    // Each heading also carries a screen-reader status word (Done, Now, Not yet).
    await expect(steps.getByRole('heading', { name: new RegExp(`^${label}`) })).toBeVisible()
  }
  await expect(steps.filter({ has: page.getByRole('heading', { name: /^Received/ }) })).toHaveClass(/\bcurrent\b/)
  await expect(page.locator('ol.track-steps > li.current')).toHaveCount(1)
  await expect(page.locator('ol.track-steps > li.reached')).toHaveCount(1)
})

test('staff screen, prepare and publish a UI-submitted matter entirely through the UI', async ({ page }) => {
  const title = `Stop the Dwarka eviction ${Date.now()}`
  const code = await bringMatter(page, 'Dwarka, Delhi')
  const submission = await db.submission.findUniqueOrThrow({ where: { trackingCode: code } })

  await loginAsStaff(page)
  await page.goto(`/dashboard/cases/${submission.caseId}`)
  await expect(page.getByText('Our landlord has locked the house')).toBeVisible()

  await page.getByLabel('There is a claim we can take to court').check()
  await page.getByLabel('Reason').fill('A claim exists and a court can hear it.')
  await page.getByRole('button', { name: 'Record review' }).click()
  await expect(page.getByRole('heading', { name: 'Prepare the public page' })).toBeVisible()

  const deadline = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  await page.getByLabel('Public title').fill(title)
  await page.getByLabel('One-line summary').fill('A family was locked out of their home without notice.')
  await page.getByLabel('Full story').fill('A public account of what happened and what the court order would change.')
  await page.getByLabel('Funding goal in rupees').fill('50000')
  await page.getByLabel('Deadline').fill(deadline)
  await page.getByRole('button', { name: 'Publish to the docket' }).click()
  await expect(page.getByRole('heading', { name: 'Prepare the public page' })).toBeHidden()

  await page.goto('/')
  await expect(page.getByText(title).first()).toBeVisible()

  await page.goto(`/refer/track?code=${code}`)
  await page.getByRole('button', { name: /check progress/i }).click()
  await expect(page.getByText('Listed for funding')).toBeVisible()
  await expect(page.getByRole('link', { name: /public page/i })).toBeVisible()
})

test('a visitor can file an urgent request through the UI', async ({ page }) => {
  await page.goto('/response')
  await expect(page.getByRole('link', { name: '112' }).first()).toHaveAttribute('href', 'tel:112')
  await page.getByLabel(/what is happening/i).fill('Imminent demolition of 40 homes.')
  await page.getByLabel(/^where\?/i).fill('Dwarka, Delhi')
  await page.getByRole('button', { name: /send for urgent review/i }).click()
  await expect(page.getByText(/request is on the response desk/i)).toBeVisible()
  await expect(page.getByText(/you did not leave a contact/i)).toBeVisible()
})

test('the operations dashboard is visible to staff', async ({ page }) => {
  const id = await createLiveCampaign(page, 'Dashboard campaign')
  await page.request.post(`/api/campaigns/${id}/back`, { data: { grossAmountPaise: 10_000, gatewayFeePaise: 0 } })

  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Operations dashboard')
  await expect(page.getByText('Dashboard campaign')).toBeVisible()
  await expect(page.getByText('Total raised')).toBeVisible()
})

test('a newly registered public user is kept out of the dashboard', async ({ page }) => {
  await loginAsPublic(page, `e2e-${Date.now()}@example.com`)

  await page.goto('/dashboard')
  // Staff guard routes to the staff sign-in (spec 08 §3).
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Staff sign in')
})

test('analytics live inside the admin dashboard', async ({ page }) => {
  await page.goto('/login/staff')
  await page.getByLabel(/email/i).fill('admin@example.com')
  await page.getByLabel(/password/i).fill('staff-pass-123')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page.getByText(/sign out/i)).toBeVisible()

  // Admins see the analytics readout as a section of the single ops console.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Operations dashboard')
  await expect(page.getByRole('heading', { name: 'Analytics', exact: true })).toBeVisible()
  await expect(page.getByText(/total raised/i).or(page.getByText(/Totals/)).first()).toBeVisible()
})
