'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { VALID_CATEGORIES, categoryLabel, type CategoryName } from '@pil/domain'
import { ErrorSummary, Field, RadioGroup, focusFirstError, type FieldErrors } from './FormField'

export interface ScreenPublishSubmission {
  whatHappened: string
  where: string | null
  applicantName: string | null
  isAnonymous: boolean
  contact: string | null
  trackingCode: string | null
}

const MIN_LEAD_DAYS = 7
const MAX_TITLE = 90
const MAX_SUMMARY = 200
const MIN_GOAL_RUPEES = 1000

const isoDate = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Staff panel on the case file: read what the person wrote, record the lawyer's
 * review, then prepare the public page and publish it to the docket. Replaces
 * calling the screen and publish APIs by hand.
 */
export default function ScreenPublishPanel({
  caseId,
  staffId,
  stage,
  canScreen,
  canPublish,
  submission,
  category,
  region,
}: {
  caseId: string
  staffId: string
  stage: string
  canScreen: boolean
  canPublish: boolean
  submission: ScreenPublishSubmission | null
  category: string
  region: string | null
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState('')

  const [verdict, setVerdict] = useState<'yes' | 'no'>('yes')
  const [reason, setReason] = useState('')

  const [pub, setPub] = useState({
    title: '',
    summary: '',
    description: '',
    category,
    region: region ?? '',
    goal: '',
    deadline: '',
  })
  const minDeadline = isoDate(new Date(Date.now() + MIN_LEAD_DAYS * 24 * 60 * 60 * 1000))

  const reviewing = stage === 'SUBMITTED' || stage === 'SCREENING'
  const approved = stage === 'APPROVED'

  async function post(path: string, payload: Record<string, unknown>, fallback: string) {
    setBusy(true)
    setServerError('')
    try {
      const res = await fetch(`/api/campaigns/${caseId}/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? fallback)
      router.refresh()
    } catch (err) {
      setServerError(err instanceof Error ? err.message : fallback)
    } finally {
      setBusy(false)
    }
  }

  function fail(next: FieldErrors) {
    setErrors(next)
    setServerError('')
    if (Object.keys(next).length > 0) focusFirstError(next)
    return Object.keys(next).length > 0
  }

  async function review(e: React.FormEvent) {
    e.preventDefault()
    const next: FieldErrors = {}
    if (!reason.trim()) next.reviewReason = 'Give the reason for this decision'
    if (fail(next)) return
    await post('screen', { decidedBy: staffId, isEligible: verdict === 'yes', reason: reason.trim() }, 'Could not record the review')
  }

  async function publish(e: React.FormEvent) {
    e.preventDefault()
    const next: FieldErrors = {}
    if (!pub.title.trim()) next.pubTitle = 'Write a public title'
    else if (pub.title.trim().length > MAX_TITLE) next.pubTitle = `The title can be at most ${MAX_TITLE} characters`
    if (!pub.summary.trim()) next.pubSummary = 'Write a one-line summary'
    else if (pub.summary.trim().length > MAX_SUMMARY) next.pubSummary = `The summary can be at most ${MAX_SUMMARY} characters`
    if (!pub.description.trim()) next.pubStory = 'Write the full story for the public'
    if (!pub.region.trim()) next.pubRegion = 'Say where this is'
    const goal = Number(pub.goal)
    if (!pub.goal || !Number.isFinite(goal) || goal < MIN_GOAL_RUPEES)
      next.pubGoal = `The funding goal must be at least ₹${MIN_GOAL_RUPEES.toLocaleString('en-IN')}`
    if (!pub.deadline) next.pubDeadline = 'Choose a deadline'
    else if (pub.deadline < minDeadline) next.pubDeadline = `The deadline must be at least ${MIN_LEAD_DAYS} days away`
    if (fail(next)) return
    await post(
      'publish',
      {
        title: pub.title.trim(),
        summary: pub.summary.trim(),
        description: pub.description.trim(),
        category: pub.category,
        region: pub.region.trim(),
        goalRupees: String(goal),
        deadlineAt: new Date(`${pub.deadline}T23:59:00`).toISOString(),
      },
      'Could not publish',
    )
  }

  const setP = <K extends keyof typeof pub>(k: K, v: (typeof pub)[K]) => setPub((p) => ({ ...p, [k]: v }))

  return (
    <section className="staff-panel screen-publish">
      <h2>Review and publish</h2>

      {submission && (
        <dl className="ledger-totals">
          <div>
            <dt>What happened</dt>
            <dd className="submission-text">{submission.whatHappened}</dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>{submission.where ?? 'Not given'}</dd>
          </div>
          <div>
            <dt>Name</dt>
            <dd>
              {submission.isAnonymous
                ? 'Asked to keep their name private'
                : (submission.applicantName ?? 'Not given')}
            </dd>
          </div>
          <div>
            <dt>Contact (staff only)</dt>
            <dd>{submission.contact ?? 'None given'}</dd>
          </div>
          <div>
            <dt>Reference number</dt>
            <dd>{submission.trackingCode ?? 'None issued'}</dd>
          </div>
        </dl>
      )}

      {canScreen && reviewing && (
        <form className="staff-form plain-form" onSubmit={review} noValidate>
          <h3>Lawyer&apos;s review</h3>
          <ErrorSummary errors={errors} serverError={serverError} />
          <RadioGroup
            name="verdict"
            legend="Your decision"
            value={verdict}
            onChange={setVerdict}
            options={[
              { value: 'yes', label: 'There is a claim we can take to court' },
              { value: 'no', label: 'We cannot take this' },
            ]}
          />
          <Field id="reviewReason" label="Reason" helper="Recorded on the case file." error={errors.reviewReason}>
            {(aria) => (
              <textarea id="reviewReason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} {...aria} />
            )}
          </Field>
          <button type="submit" disabled={busy}>
            Record review
          </button>
        </form>
      )}

      {canPublish && approved && (
        <form className="staff-form plain-form" onSubmit={publish} noValidate>
          <h3>Prepare the public page</h3>
          <ErrorSummary errors={errors} serverError={serverError} />
          <Field id="pubTitle" label="Public title" helper={`At most ${MAX_TITLE} characters.`} error={errors.pubTitle}>
            {(aria) => (
              <input id="pubTitle" value={pub.title} maxLength={MAX_TITLE + 20} onChange={(e) => setP('title', e.target.value)} {...aria} />
            )}
          </Field>
          <Field id="pubSummary" label="One-line summary" helper={`At most ${MAX_SUMMARY} characters.`} error={errors.pubSummary}>
            {(aria) => (
              <input id="pubSummary" value={pub.summary} maxLength={MAX_SUMMARY + 40} onChange={(e) => setP('summary', e.target.value)} {...aria} />
            )}
          </Field>
          <Field
            id="pubStory"
            label="Full story"
            helper="Written for the public. Do not include the person's contact, and include their name only with consent."
            error={errors.pubStory}
          >
            {(aria) => (
              <textarea id="pubStory" value={pub.description} rows={8} onChange={(e) => setP('description', e.target.value)} {...aria} />
            )}
          </Field>
          <Field id="pubCategory" label="Category">
            {(aria) => (
              <select id="pubCategory" value={pub.category} onChange={(e) => setP('category', e.target.value)} {...aria}>
                {VALID_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c as CategoryName)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="pubRegion" label="Region" error={errors.pubRegion}>
            {(aria) => <input id="pubRegion" value={pub.region} onChange={(e) => setP('region', e.target.value)} {...aria} />}
          </Field>
          <Field
            id="pubGoal"
            label="Funding goal in rupees"
            helper={`At least ₹${MIN_GOAL_RUPEES.toLocaleString('en-IN')}.`}
            error={errors.pubGoal}
          >
            {(aria) => (
              <input id="pubGoal" type="number" inputMode="numeric" min={MIN_GOAL_RUPEES} value={pub.goal} onChange={(e) => setP('goal', e.target.value)} {...aria} />
            )}
          </Field>
          <Field id="pubDeadline" label="Deadline" helper={`At least ${MIN_LEAD_DAYS} days from today.`} error={errors.pubDeadline}>
            {(aria) => (
              <input id="pubDeadline" type="date" min={minDeadline} value={pub.deadline} onChange={(e) => setP('deadline', e.target.value)} {...aria} />
            )}
          </Field>
          <button type="submit" disabled={busy}>
            Publish to the docket
          </button>
        </form>
      )}
    </section>
  )
}
