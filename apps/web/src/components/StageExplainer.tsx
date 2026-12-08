import { stageGuide } from '@pil/domain'

type Props = {
  entryType: 'FUNDED' | 'DISPATCHED'
  stage: string
  /** A LIVE matter past its deadline: funding has closed and pledges are being settled. */
  closing?: boolean
  /** "inline" is the one-sentence form used on a backer's own page. */
  variant?: 'box' | 'inline'
}

export default function StageExplainer({ entryType, stage, closing = false, variant = 'box' }: Props) {
  const guide = closing
    ? { label: 'Closing', meaning: 'Deadline passed. Pledges are being settled.', next: null }
    : stageGuide(entryType, stage)
  if (variant === 'inline') {
    return <p className="stage-inline">Where it stands: {guide.meaning}</p>
  }
  return (
    <section className="stage-explainer" aria-labelledby="stage-explainer-heading">
      <h2 id="stage-explainer-heading">Where this matter stands</h2>
      <p className="stage-explainer-label">
        <span className={`stage stage-${closing ? 'closing' : stage.toLowerCase()}`}>{guide.label}</span>
      </p>
      <p>{guide.meaning}</p>
      {guide.next && (
        <p className="stage-explainer-next">
          <strong>Next:</strong> {guide.next}
        </p>
      )}
    </section>
  )
}
