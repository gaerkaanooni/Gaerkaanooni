import { MATTER_ROAD, roadIndex } from '@pil/domain'

/**
 * The six steps a funded matter travels. Renders nothing for the urgent track
 * and for matters off the road (rejected, expired, closed): the stage
 * explainer covers those.
 */
export default function MatterRoad({ entryType, stage }: { entryType: 'FUNDED' | 'DISPATCHED'; stage: string }) {
  if (entryType !== 'FUNDED') return null
  const current = roadIndex(stage)
  if (current < 0) return null
  return (
    <div className="matter-road-wrap" role="group" aria-label="Steps of a matter">
      <ol className="matter-road">
        {MATTER_ROAD.map((step, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'upcoming'
          return (
            <li
              key={step.key}
              className={`road-step road-${state}`}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="road-mark" aria-hidden="true">
                {state === 'done' ? '✓' : i + 1}
              </span>
              <span className="road-text">
                <span className="road-label">{step.label}</span>
                <span className="road-state">{state === 'done' ? 'Done' : state === 'current' ? 'Now' : 'Later'}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
