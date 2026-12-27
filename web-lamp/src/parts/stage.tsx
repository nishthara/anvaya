import type { Member, Named } from '@anvaya/shared'
import { nameIn } from '../../../web/src/flows'
import { Link } from '../../../web-grey/src/router'
import type { NewLine } from '../../../web-grey/src/whats-new'
import { drawingOf } from '../puppets/cast'
import { OnStage } from '../puppets/puppet'
import { lookOf } from '../puppets/who'
import { initialOf, whoJoined } from './face'
import { Lit } from './lit'

/** What is gone while home is open leaves its place empty, so that nothing moves. */
export const itsPlace = (isGone: boolean) => (isGone ? ' its-place' : '')

interface StageProps extends NewLine {
  isGone: boolean
  from: Named
  members: Member[]
}

/** Feet on the hill, and the head well inside the light. */
const inTheLight = (tall: number) => ({ x: 172, y: 304, size: 240 / Math.max(200, tall) })

/** One person in the light, and one sentence. A letter stands there for whoever hasn't joined. */
export function OnTheStage({ to, step, title, where, open, isGone, from, members }: StageProps) {
  const who = whoJoined(members, from.personId)
  const look = who && lookOf(who)
  return (
    <Link to={to} className={`stage${itsPlace(isGone)}`} data-step={isGone ? undefined : step}>
      <Lit>
        {look ? (
          <OnStage figure={look.figure} rim={look.rim} {...inTheLight(drawingOf(look.figure).tall)} />
        ) : (
          <text x="180" y="212" className="in-the-moon">
            {initialOf(nameIn(members, from) ?? from.name ?? '')}
          </text>
        )}
      </Lit>
      <h2 className="shout">{title}</h2>
      <span>{where}</span>
      <span className="big">{open}</span>
    </Link>
  )
}
