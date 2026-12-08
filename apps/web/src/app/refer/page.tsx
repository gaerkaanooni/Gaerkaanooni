import { redirect } from 'next/navigation'

/**
 * The GTM copy advertises "/refer" as the referral intake. The unified intake
 * page owns the form (one form, two intents), so /refer lands there with the
 * "for someone else" mode switched on.
 */
export default function ReferPage() {
  redirect('/submit?for=other')
}
