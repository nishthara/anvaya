import { drawingOf } from './cast'
import type { Figure } from './cast'
import type { Look } from './who'

interface OnStage {
  figure: Figure
  x?: number
  y?: number
  size?: number
  rim?: Look['rim']
  /** Everybody looks to the right, unless somebody stands there to talk to. */
  isTurned?: boolean
}

/** One puppet inside a drawing. The light comes from behind, so its edge glows on one side. */
export function OnStage({ figure, x = 0, y = 0, size = 1, isTurned = false, rim = 'ember' }: OnStage) {
  const { drawn } = drawingOf(figure)
  return (
    <g transform={`translate(${String(x)} ${String(y)}) scale(${String(isTurned ? -size : size)} ${String(size)})`}>
      <g className={`edge ${rim}`} transform="translate(-3 -2.500)">
        {drawn}
      </g>
      <g className="body">{drawn}</g>
    </g>
  )
}

/** One puppet by itself, from its head to its feet. Whoever can't see it reads the name beside it. */
export function Puppet({ figure, rim = 'ember' }: Pick<OnStage, 'figure' | 'rim'>) {
  const high = drawingOf(figure).tall + 4
  return (
    <svg className="drawn" viewBox={`-62 ${String(-high)} 146 ${String(high + 2)}`} aria-hidden="true">
      <OnStage figure={figure} rim={rim} />
    </svg>
  )
}
