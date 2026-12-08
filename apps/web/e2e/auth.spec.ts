import { expect, test } from '@playwright/test'
import { loginAsPublic } from './helpers'

test.describe('public email-OTP auth', () => {
  test('a citizen signs in with the email OTP code', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/email address/i).fill('citizen@example.com')
    await page.getByRole('button', { name: /send me a code/i }).click()

    await expect(page.getByText(/your code is/i)).toBeVisible()
    const devCode = await page.getByText(/your code is/i).locator('strong').textContent()
    expect(devCode).toMatch(/^\d{6}$/)

    await page.getByLabel(/6-digit code/i).fill(devCode ?? '')
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.getByText(/sign out/i)).toBeVisible()
  })

  test('rejects a wrong code', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/email address/i).fill('citizen@example.com')
    await page.getByRole('button', { name: /send me a code/i }).click()
    await expect(page.getByText(/your code is/i)).toBeVisible()

    await page.getByLabel(/6-digit code/i).fill('000000')
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.getByText(/invalid or expired code/i)).toBeVisible()
  })

  test('rejects an invalid email', async ({ request }) => {
    const res = await request.post('/api/public-auth/otp', { data: { email: 'not-an-email' } })
    expect(res.status()).toBe(400)
    expect((await res.json()).error).toMatch(/valid email/i)
  })

  test('a citizen signs out after signing in', async ({ page }) => {
    await loginAsPublic(page, `signout-${Date.now()}@example.com`)

    await page.getByRole('button', { name: /sign out/i }).click()
    // Sign-out hard-navigates; the fresh document shows "Sign in" again.
    await expect(
      page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: /sign in/i }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('button', { name: /sign out/i })).toHaveCount(0)
  })

  test('a citizen signs in with Google via the mock provider', async ({ page }) => {
    await page.goto('/login')
    // Wait for hydration: clicking before React attaches handlers loses the
    // post-login navigation on a cold dev server.
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: /continue with google/i }).click()
    await expect(page.getByText(/sign out/i)).toBeVisible()
    await page.goto('/')
    await expect(
      page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: /get help/i }),
    ).toBeVisible()
  })

  test('a newly registered public user becomes a PUBLIC role and is barred from staff pages', async ({
  page,
  request,
}) => {
  const email = `register-${Date.now()}@example.com`
  const res = await request.post('/api/register', {
    data: { name: 'Test Citizen', email, password: 'longpassword1' },
  })
  expect(res.status()).toBe(201)

  await loginAsPublic(page, email)
  // Staff-guarded surfaces all route to the staff sign-in (spec 08 §3).
  await page.goto('/login/staff')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Staff sign in')
  await page.goto('/analytics')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Staff sign in')
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Staff sign in')
})
})

test.describe('staff auth', () => {
  test('a staff member signs in with their credentials and can reach the dashboard', async ({ page }) => {
    await page.goto('/login/staff')
    await page.getByLabel(/email/i).fill('staff@example.com')
    await page.getByLabel(/password/i).fill('staff-pass-123')
    await page.getByRole('button', { name: /sign in/i }).click()

    await expect(page.getByText(/sign out/i)).toBeVisible()
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Operations dashboard')
  })

  test('rejects a wrong password', async ({ page }) => {
    await page.goto('/login/staff')
    await page.getByLabel(/email/i).fill('staff@example.com')
    await page.getByLabel(/password/i).fill('wrong-pass')
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByText(/invalid email or password/i)).toBeVisible()
  })

  test('a staff member signs out', async ({ page, request }) => {
    await page.goto('/login/staff')
    await page.getByLabel(/email/i).fill('staff@example.com')
    await page.getByLabel(/password/i).fill('staff-pass-123')
    await page.getByRole('button', { name: /sign in/i }).click()
    await page.waitForURL('**/dashboard', { timeout: 15_000 })
    await expect(page.getByText(/sign out/i)).toBeVisible()

    await page.getByRole('button', { name: /sign out/i }).click()
    // Hard navigation home after the logout POST — allow for a cold route.
    await page.waitForURL(/\/$|\/\?/, { timeout: 20_000 })

    const res = await request.get('/dashboard', { maxRedirects: 0 })
    expect(res.status()).toBe(307)
    expect(res.headers().location).toMatch(/\/login/)
  })
})
test('a staff member changes their own password from the account page', async ({ page, browser }) => {
  // A dedicated account, so the shared staff logins other specs use are untouched.
  const { registerUser, setRole } = await import('@pil/db')
  const { db } = await import('./helpers')
  const email = `pw-change-${Date.now()}@example.com`
  const user = await registerUser(db, { email, password: 'one-time-pass-1', name: 'Password Tester' })
  await setRole(db, { userId: user.id, role: 'LAWYER', actorId: 'e2e' })

  await page.goto('/login/staff', { waitUntil: 'networkidle' })
  await page.getByLabel(/email/i).fill(email)
  await page.getByLabel(/password/i).fill('one-time-pass-1')
  await page.getByRole('button', { name: /sign in/i }).click()
  await page.waitForURL('**/dashboard', { timeout: 15_000 })

  await page.getByRole('link', { name: /your account and password/i }).click()
  await page.waitForURL('**/dashboard/account')
  await page.waitForLoadState('networkidle')

  // A wrong current password is refused.
  await page.getByLabel('Current password').fill('not-the-password')
  await page.getByLabel('New password', { exact: true }).fill('a-brand-new-pass-2')
  await page.getByLabel('New password, again').fill('a-brand-new-pass-2')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.locator('.gate-error')).toContainText('The current password is not correct')

  await page.getByLabel('Current password').fill('one-time-pass-1')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('status')).toContainText('Password changed')

  // The old password no longer signs in; the new one does.
  const fresh = await browser.newContext()
  const old = await fresh.request.post('/api/staff/login', { data: { email, password: 'one-time-pass-1' } })
  expect(old.status()).toBe(401)
  const now = await fresh.request.post('/api/staff/login', { data: { email, password: 'a-brand-new-pass-2' } })
  expect(now.status()).toBe(200)
  await fresh.close()
})
