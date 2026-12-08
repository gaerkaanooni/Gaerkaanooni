'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckField, ErrorSummary, Field, focusFirstError, type FieldErrors } from './FormField'

function HelplineLines() {
  return (
    <ul className="helpline-lines">
      <li>
        In immediate danger? Call <a href="tel:112">112</a>.
      </li>
      <li>
        Need a free government lawyer? Call the NALSA legal aid helpline on <a href="tel:15100">15100</a>.
      </li>
    </ul>
  )
}

export default function ResponseIntakeForm() {
  const [form, setForm] = useState({
    whatHappened: '',
    where: '',
    when: '',
    applicantName: '',
    contact: '',
    isAnonymous: false,
  })
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle')
  const [errors, setErrors] = useState<FieldErrors>({})
  const successRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (status === 'success') successRef.current?.focus()
  }, [status])
  const [serverError, setServerError] = useState('')
  const [gaveContact, setGaveContact] = useState(false)

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const localErrors: FieldErrors = {}
    if (form.whatHappened.trim().length === 0) localErrors.whatHappened = 'Tell us what is happening'
    if (form.where.trim().length === 0) localErrors.where = 'Tell us where it is happening'
    setErrors(localErrors)
    setServerError('')
    if (Object.keys(localErrors).length > 0) {
      focusFirstError(localErrors)
      return
    }
    setStatus('submitting')
    try {
      const res = await fetch('/api/response-intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatHappened: form.whatHappened.trim(),
          where: form.where.trim(),
          when: form.when.trim() || null,
          applicantName: form.applicantName.trim() || null,
          contact: form.contact.trim() || null,
          isAnonymous: form.isAnonymous,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Submission failed')
      setGaveContact(form.contact.trim().length > 0)
      setStatus('success')
    } catch (err) {
      setStatus('error')
      setServerError(err instanceof Error ? err.message : 'Submission failed. Please try again.')
    }
  }

  if (status === 'success') {
    return (
      <div className="about-teaser reveal" aria-live="polite">
        <p className="kicker">Received</p>
        <h2 ref={successRef} tabIndex={-1}>Your request is on the response desk</h2>
        <p>
          A volunteer lawyer checks every urgent request before any lawyer or money is sent. We cannot promise to
          take every matter.
        </p>
        <p>
          {gaveContact
            ? 'If we can act, a lawyer will reach you on the contact you gave.'
            : 'You did not leave a contact, so we cannot reach you. We will act on what you wrote if we can. You can send this again with a phone number.'}
        </p>
        <HelplineLines />
        <a href="/" className="button">
          Back to the docket
        </a>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="plain-form" noValidate>
      <ErrorSummary errors={errors} serverError={status === 'error' ? serverError : ''} />
      <Field
        id="whatHappened"
        label="What is happening?"
        helper="For example: officials have said our homes will be demolished on Friday."
        error={errors.whatHappened}
      >
        {(aria) => (
          <textarea
            id="whatHappened"
            value={form.whatHappened}
            onChange={(e) => set('whatHappened', e.target.value)}
            {...aria}
          />
        )}
      </Field>
      <Field id="where" label="Where?" helper="The place, town or district." error={errors.where}>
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
      <Field id="when" label="When is it due to happen, or when did it happen?" helper="A date, or words like “this Friday”.">
        {(aria) => <input id="when" value={form.when} onChange={(e) => set('when', e.target.value)} {...aria} />}
      </Field>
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
      <Field
        id="contact"
        label="Phone number or email"
        helper="Without a way to reach you, we can only act on what you write here."
      >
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
      <p className="field-help expectation">
        A volunteer lawyer checks every urgent request before any lawyer or money is sent. We cannot promise to take
        every matter.
      </p>
      <button type="submit" disabled={status === 'submitting'}>
        {status === 'submitting' ? 'Sending…' : 'Send for urgent review'}
      </button>
    </form>
  )
}
