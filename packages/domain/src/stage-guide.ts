import type { CaseStage, EntryType } from './lifecycle'

/**
 * The public stage guide: one plain-language description of every stage, used
 * on the docket, the matter page, the backer's docket and the staff case file.
 * Most visitors have never followed a court case, so each stage says what it
 * means and what comes next. Never show a raw stage enum to a person.
 */
export interface StageGuide {
  /** Short label for stamps and pills. */
  label: string
  /** One sentence: what this stage means, in plain words. */
  meaning: string
  /** One sentence: what happens next. Null when the matter has ended. */
  next: string | null
}

const FUNDED: Record<CaseStage, StageGuide | undefined> = {
  SUBMITTED: {
    label: 'Received',
    meaning: 'We have the matter. A lawyer has not reviewed it yet.',
    next: 'A volunteer lawyer reviews it.',
  },
  SCREENING: {
    label: 'Being reviewed',
    meaning: 'A volunteer lawyer is checking whether there is a legal claim and a court that can hear it.',
    next: 'The lawyer decides whether we can take it to court.',
  },
  APPROVED: {
    label: 'Approved',
    meaning: 'A lawyer found a claim worth taking to court. Its public page is being prepared.',
    next: 'It is listed for public funding with a goal and a deadline.',
  },
  REJECTED: {
    label: 'Not taken up',
    meaning: 'After review, this is not a matter we can take to court.',
    next: null,
  },
  LIVE: {
    label: 'Raising funds',
    meaning: 'A lawyer has screened this matter and it is open for pledges until its deadline.',
    next: 'If the goal is met, a lawyer is assigned. If it is missed, every pledge is refunded in full.',
  },
  FUNDED: {
    label: 'Funded',
    meaning: 'The goal was met. The money is held for this matter and nothing else.',
    next: 'A lawyer is assigned to prepare the court papers.',
  },
  EXPIRED: {
    label: 'Goal missed',
    meaning: 'The deadline passed below the goal. Every pledge is being refunded in full.',
    next: 'The matter is closed once all refunds are issued.',
  },
  ASSIGNED: {
    label: 'Lawyer assigned',
    meaning: 'A lawyer has taken the matter and is preparing the court papers.',
    next: 'The petition is filed in court.',
  },
  FILED: {
    label: 'Filed in court',
    meaning: 'The court has received the petition and given it a number.',
    next: 'The court lists it for a first hearing.',
  },
  IN_PROGRESS: {
    label: 'Hearings under way',
    meaning: 'The court is hearing the matter. This can take months. Each hearing is reported on this page.',
    next: 'The court passes an order, or the matter is settled.',
  },
  RESOLVED: {
    label: 'Decided',
    meaning: 'The court has passed an order, or the matter was settled. The outcome is published on this page.',
    next: null,
  },
  CLOSED: {
    label: 'Closed',
    meaning: 'This matter is closed. Pledges were refunded in full.',
    next: null,
  },
  AWAITING_FUNDS: undefined,
  DISPATCHED: undefined,
}

const DISPATCHED: Record<CaseStage, StageGuide | undefined> = {
  ...FUNDED,
  SCREENING: {
    label: 'Being verified',
    meaning: 'A volunteer lawyer is confirming the facts before any money or lawyer is sent.',
    next: 'If it qualifies, a lawyer is sent the same day from the response fund.',
  },
  AWAITING_FUNDS: {
    label: 'Waiting for funds',
    meaning: 'This urgent matter is verified, but the response fund does not hold enough to act yet.',
    next: 'A lawyer is sent as soon as the fund is topped up.',
  },
  DISPATCHED: {
    label: 'Lawyer sent',
    meaning: 'A lawyer has been sent, paid for from the response fund.',
    next: 'What was done is published on this page.',
  },
  LIVE: {
    label: 'Urgent action under way',
    meaning: 'A lawyer is acting on this urgent matter, paid for from the response fund.',
    next: 'The matter moves to court hearings, and each one is reported here.',
  },
}

const FALLBACK: StageGuide = { label: 'In review', meaning: 'This matter is being looked at.', next: null }

export function stageGuide(entryType: EntryType | 'FUNDED' | 'DISPATCHED', stage: string): StageGuide {
  const table = entryType === 'dispatched' || entryType === 'DISPATCHED' ? DISPATCHED : FUNDED
  return table[stage as CaseStage] ?? FALLBACK
}

/**
 * The road a funded matter travels, in order, for the progress steps shown on
 * a matter's page. Each step lists the stages that count as "at this step".
 */
export const MATTER_ROAD: readonly { key: string; label: string; stages: readonly CaseStage[] }[] = [
  { key: 'screened', label: 'Screened by a lawyer', stages: ['SUBMITTED', 'SCREENING', 'APPROVED'] },
  { key: 'funding', label: 'Raising funds', stages: ['LIVE'] },
  { key: 'counsel', label: 'Lawyer assigned', stages: ['FUNDED', 'ASSIGNED'] },
  { key: 'filed', label: 'Filed in court', stages: ['FILED'] },
  { key: 'hearings', label: 'Hearings', stages: ['IN_PROGRESS'] },
  { key: 'decided', label: 'Decided', stages: ['RESOLVED'] },
]

/** Index of the road step a stage sits at, or -1 when the stage is off the road (rejected, expired, closed). */
export function roadIndex(stage: string): number {
  return MATTER_ROAD.findIndex((step) => step.stages.includes(stage as CaseStage))
}

/** Matter number as shown to people: "№ 0042". */
export function formatMatterNo(matterNo: number): string {
  return `№ ${String(matterNo).padStart(4, '0')}`
}
