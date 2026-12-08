'use client'

import { useEffect, useRef, useState } from 'react'
import { track } from '@/lib/analytics'
import { CATEGORY_LABELS, PLAIN_CATEGORY_ORDER } from '@/lib/categoryLabels'
import { CheckField, ErrorSummary, Field, RadioGroup, focusFirstError, type FieldErrors } from './FormField'

type Affects = 'SELF' | 'MANY' | 'UNSURE'

const MIN_STORY = 30
const looksLikeContact = (v: string) => v.includes('@') || v.replace(/\D/g, '').length >= 7

/** The three steps after sending, shown above the form and again on the success screen. */
function NextSteps() {
  return (
    <section className="next-steps" aria-labelledby="next-steps-title">
      <p className="next-steps-title" id="next-steps-title">
        What happens after you send this
      </p>
      <ol>
        <li>A volunteer lawyer reads it.</li>
        <li>If there is a legal claim, we may list it for public funding. We will ask you first.</li>
        <li>If we cannot take it, we say so, and point you to free legal aid.</li>
      </ol>
    </section>
  )
}

/**
 * Unified intake form.
 *
 * One form, two intents:
 *  - `for === 'self'`   a matter in the person's own words (posts to /api/campaigns).
 *    They never fill in a title, goal or deadline: staff decide those.
 *  - `for === 'other'`  referring someone else's matter (posts to /api/referrals);
 *    this mode reveals a consent-to-contact field and "who needs the hearing".
 */
export default function IntakeForm({
  initialFor = 'self',
}: {
  initialFor?: 'self' | 'other'
}) {
  const [forWhom, setForWhom] = useState<'self' | 'other'>(initialFor)
  const [form, setForm] = useState({
    category: 'OTHER',
    region: '',
    whatHappened: '',
    // self mode
    where: '',
    affects: 'SELF' as Affects,
    urgent: false,
    applicantName: '',
    contact: '',
    isAnonymous: false,
    // other mode
    referredFor: '',
    contactConsented: false,
    referrer: '',
    referrerContact: '',
  })
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState('')
  const [copied, setCopied] = useState(false)
  // The reference number returned for a matter or referral: the person's only key
  // to follow progress without an account.
  const [trackingCode, setTrackingCode] = useState<string | null>(null)
  const successRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (status === 'success') successRef.current?.focus()
  }, [status])

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const localErrors: FieldErrors = {}
    if (forWhom === 'other') {
      if (form.referredFor.trim().length === 0) localErrors.referredFor = 'Tell us who needs a hearing'
      if (form.whatHappened.trim().length === 0) localErrors.whatHappened = 'Tell us what happened'
    } else {
      if (form.whatHappened.trim().length < MIN_STORY)
        localErrors.whatHappened = `Tell us a little more about what happened. Please write at least ${MIN_STORY} characters.`
      if (form.where.trim().length === 0) localErrors.where = 'Tell us where it happened'
      if (!looksLikeContact(form.contact.trim()))
        localErrors.contact = 'Give a phone number or email, so a lawyer can reach you'
    }
    setErrors(localErrors)
    setServerError('')
    if (Object.keys(localErrors).length > 0) {
      focusFirstError(localErrors)
      return
    }

    setStatus('submitting')
    try {
      if (forWhom === 'other') {
        const res = await fetch('/api/referrals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            referredFor: form.referredFor.trim(),
            matter: form.whatHappened.trim(),
            category: form.category === 'OTHER' ? null : form.category,
            region: form.region.trim() || null,
            contact: form.contact.trim() || null,
            contactConsented: form.contactConsented,
            referrer: form.referrer.trim() || null,
            referrerContact: form.referrerContact.trim() || null,
          }),
        })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error ?? 'Submission failed')
        if (typeof body.trackingCode === 'string') setTrackingCode(body.trackingCode)
        void track({ name: 'referral_submitted', props: { category: form.category } })
        setStatus('success')
        return
      }

      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatHappened: form.whatHappened.trim(),
          where: form.where.trim(),
          affects: form.affects,
          category: form.category,
          urgent: form.urgent,
          applicantName: form.applicantName.trim() || null,
          contact: form.contact.trim(),
          isAnonymous: form.isAnonymous,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Submission failed')
      if (typeof body.trackingCode === 'string') setTrackingCode(body.trackingCode)
      void track({ name: 'submit_case', props: { category: form.category, track: 'CAMPAIGN' } })
      setStatus('success')
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Submission failed. Please try again.')
      setStatus('error')
    }
  }

  async function copyCode() {
    if (!trackingCode) return
    try {
      await navigator.clipboard.writeText(trackingCode)
      setCopied(true)
    } catch {
      // Clipboard can be blocked; the number stays on screen to copy by hand.
    }
  }

  if (status === 'success') {
    const progressHref = trackingCode ? `/refer/track?code=${encodeURIComponent(trackingCode)}` : '/refer/track'
    if (forWhom === 'other') {
      return (
        <div className="about-teaser reveal">
          <p className="kicker">Thank you</p>
          <h2 ref={successRef} tabIndex={-1}>We have received your referral</h2>
          <p>
            A volunteer lawyer will read it. If there is a safe way to reach the person, we will use it only with
            their agreement.
          </p>
          {trackingCode && (
            <>
              <div className="receipt" style={{ margin: '18px auto' }}>
                <div className="receipt-row">
                  <span>Reference number</span>
                  <strong>{trackingCode}</strong>
                </div>
                <div className="receipt-row">
                  <span>Sent</span>
                  <span>{new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                </div>
              </div>
              <p style={{ maxWidth: 480, margin: '0 auto 16px' }}>
                This number shows progress on the matter, never the person. Keep it, and check progress any time
                without an account.
              </p>
              <a href={progressHref} className="button">
                Check progress
              </a>
            </>
          )}
          <div style={{ marginTop: trackingCode ? 14 : 0 }}>
            <a href="/" className={trackingCode ? 'button ghost' : 'button'}>
              Back to the docket
            </a>
          </div>
        </div>
      )
    }
    return (
      <div className="about-teaser reveal" aria-live="polite">
        <p className="kicker">Received</p>
        <h2 ref={successRef} tabIndex={-1}>Your matter is with our lawyers</h2>
        {trackingCode && (
          <>
            <span className="sr-only">Your reference number: </span>
            <p className="reference-number">
              {trackingCode}
            </p>
            <button type="button" className="ghost" onClick={copyCode}>
              {copied ? 'Copied' : 'Copy number'}
            </button>
            <p style={{ maxWidth: 480, margin: '14px auto 16px' }}>
              Keep this number. It lets you see how far the review has got, without an account.
            </p>
            <a href={progressHref} className="button">
              Check progress
            </a>
          </>
        )}
        <NextSteps />
        <p className="muted">If you do not hear from us and it becomes urgent, use <a href="/response">urgent help</a>.</p>
      </div>
    )
  }

  const categorySelect = (
    <Field id="category" label="What kind of matter is it?" helper="Choose the closest. A lawyer will correct it if needed." error={errors.category}>
      {(aria) => (
        <select id="category" value={form.category} onChange={(e) => set('category', e.target.value)} {...aria}>
          {PLAIN_CATEGORY_ORDER.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      )}
    </Field>
  )

  return (
    <>
      {forWhom === 'self' && (
        <>
          <NextSteps />
          <p className="next-steps-note">
            It costs nothing to ask. We are volunteers, so a reply can take time. If it cannot wait, use{' '}
            <a href="/response">urgent help</a>.
          </p>
        </>
      )}
      <form onSubmit={submit} className="plain-form" noValidate>
        <div className="intake-mode" role="group" aria-label="Who is this for?">
          <button
            type="button"
            className={forWhom === 'self' ? 'selected' : ''}
            aria-pressed={forWhom === 'self'}
            onClick={() => setForWhom('self')}
          >
            For myself
          </button>
          <button
            type="button"
            className={forWhom === 'other' ? 'selected' : ''}
            aria-pressed={forWhom === 'other'}
            onClick={() => setForWhom('other')}
          >
            For someone else
          </button>
        </div>

        <ErrorSummary errors={errors} serverError={status === 'error' ? serverError : ''} />

        {forWhom === 'other' ? (
          <>
            <Field id="referredFor" label="Who needs a fair hearing?" helper="Their name or initials, whatever feels right." error={errors.referredFor}>
              {(aria) => (
                <input
                  id="referredFor"
                  value={form.referredFor}
                  onChange={(e) => set('referredFor', e.target.value)}
                  autoComplete="off"
                  {...aria}
                />
              )}
            </Field>
            <Field id="whatHappened" label="What happened?" helper="Use their words if you can. You do not need legal language." error={errors.whatHappened}>
              {(aria) => (
                <textarea
                  id="whatHappened"
                  value={form.whatHappened}
                  onChange={(e) => set('whatHappened', e.target.value)}
                  {...aria}
                />
              )}
            </Field>
            {categorySelect}
            <Field id="region" label="Where did it happen?" helper="A city or district is enough.">
              {(aria) => (
                <input id="region" value={form.region} onChange={(e) => set('region', e.target.value)} {...aria} />
              )}
            </Field>
            <fieldset className="gate-fieldset">
              <legend>Contact and privacy</legend>
              <Field id="contact" label="A contact for them" helper="Phone or email. Only if they are happy to be contacted.">
                {(aria) => (
                  <input
                    id="contact"
                    value={form.contact}
                    onChange={(e) => set('contact', e.target.value)}
                    inputMode="email"
                    autoComplete="off"
                    {...aria}
                  />
                )}
              </Field>
              <CheckField
                id="contactConsented"
                label="They know and are happy for us to contact them"
                checked={form.contactConsented}
                onChange={(v) => set('contactConsented', v)}
              />
            </fieldset>
            <Field id="referrer" label="Your name" helper="Optional.">
              {(aria) => (
                <input
                  id="referrer"
                  value={form.referrer}
                  onChange={(e) => set('referrer', e.target.value)}
                  autoComplete="name"
                  {...aria}
                />
              )}
            </Field>
            <Field id="referrerContact" label="How can we reach you?" helper="Optional. A phone number or email, in case we need details.">
              {(aria) => (
                <input
                  id="referrerContact"
                  value={form.referrerContact}
                  onChange={(e) => set('referrerContact', e.target.value)}
                  inputMode="email"
                  autoComplete="email"
                  {...aria}
                />
              )}
            </Field>
          </>
        ) : (
          <>
            <Field id="whatHappened" label="What happened?" helper="Use your own words. You do not need legal language." error={errors.whatHappened}>
              {(aria) => (
                <textarea
                  id="whatHappened"
                  value={form.whatHappened}
                  onChange={(e) => set('whatHappened', e.target.value)}
                  {...aria}
                />
              )}
            </Field>
            <Field id="where" label="Where did it happen?" helper="A city or district is enough." error={errors.where}>
              {(aria) => (
                <input
                  id="where"
                  value={form.where}
                  onChange={(e) => set('where', e.target.value)}
                  autoComplete="address-level2"
                  {...aria}
                />
              )}
            </Field>
            <RadioGroup
              name="affects"
              legend="Who is affected?"
              value={form.affects}
              onChange={(v) => set('affects', v)}
              options={[
                { value: 'SELF', label: 'Me or my family' },
                { value: 'MANY', label: 'Many people in my area' },
                { value: 'UNSURE', label: 'I am not sure' },
              ]}
            />
            {categorySelect}
            <RadioGroup
              name="urgent"
              legend="Is something about to happen soon?"
              value={form.urgent ? 'yes' : 'no'}
              onChange={(v) => set('urgent', v === 'yes')}
              options={[
                { value: 'no', label: 'No' },
                { value: 'yes', label: 'Yes, within days' },
              ]}
            />
            {form.urgent && (
              <div className="callout" role="note">
                <p>
                  If a home may be demolished, someone may be evicted, or a person is being held, use urgent help
                  instead. It is faster.
                </p>
                <a href="/response" className="button">
                  Go to urgent help
                </a>
              </div>
            )}
            <Field id="applicantName" label="Your name" helper="Optional. Your name is never shown publicly unless you agree.">
              {(aria) => (
                <input
                  id="applicantName"
                  value={form.applicantName}
                  onChange={(e) => set('applicantName', e.target.value)}
                  autoComplete="name"
                  {...aria}
                />
              )}
            </Field>
            <CheckField
              id="isAnonymous"
              label="Keep my name private"
              checked={form.isAnonymous}
              onChange={(v) => set('isAnonymous', v)}
            />
            <Field id="contact" label="How can a lawyer reach you?" helper="A phone number or email. We only use this to talk to you about this matter." error={errors.contact}>
              {(aria) => (
                <input
                  id="contact"
                  value={form.contact}
                  onChange={(e) => set('contact', e.target.value)}
                  inputMode="email"
                  autoComplete="email"
                  {...aria}
                />
              )}
            </Field>
          </>
        )}

        <button type="submit" disabled={status === 'submitting'}>
          {status === 'submitting' ? 'Sending…' : forWhom === 'other' ? 'Send this referral' : 'Send to our lawyers'}
        </button>
      </form>
    </>
  )
}
