import type { FaceProps, Who } from '../../../web-grey/src/parts/face'
import { initialOf, Picture, whoJoined } from '../../../web-grey/src/parts/face'
import { useAddress } from '../../../web-grey/src/router'
import { Puppet } from '../puppets/puppet'
import { lookOf } from '../puppets/who'
import { isQuiet } from '../quiet'

export { initialOf, Picture, whoJoined }
export type { FaceProps, Who }

type Somebody = Pick<FaceProps, 'name' | 'who' | 'childId'>

/** Somebody in a round light. A letter stands there for whoever hasn't joined, and for everybody on a quiet page. */
export function Face({ name, who, childId, picture, size = '' }: FaceProps) {
  const drawn: Somebody = isQuiet(useAddress()) ? { name } : { name, who, ...(childId && { childId }) }
  return (
    <span
      className={`face ${size} ${drawn.who ? lookOf(drawn.who).light : ''}`}
      data-letter={drawn.who || drawn.childId ? initialOf(name) : undefined}
      aria-hidden="true"
    >
      <Drawn {...drawn} />
      {picture && <Picture key={picture} id={picture} />}
    </span>
  )
}

/** A child never looks like a grown-up. */
function Drawn({ name, who, childId }: Somebody) {
  if (childId) return <Puppet figure="child" />
  if (!who) return initialOf(name)
  const { figure, rim } = lookOf(who)
  return <Puppet figure={figure} rim={rim} />
}
