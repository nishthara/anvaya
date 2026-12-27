import type { Circle, Member, PersonId } from '@anvaya/shared'
import { useWords } from '../../../web-grey/src/copy'
import { Picture } from '../../../web-grey/src/parts/face'
import { Puppet } from '../puppets/puppet'
import { lookOf } from '../puppets/who'
import { initialOf } from './face'

/** A circle: up to three who are in it, in one light. */
export function Ball({ circle, me, hasNews }: { circle: Circle; me: PersonId; hasNews: boolean }) {
  const copy = useWords()
  const others = circle.members.filter(({ id }) => id !== me)
  return (
    <span className="ball">
      {(others.length > 0 ? others : circle.members).slice(0, 3).map((one) => (
        <span key={one.id} aria-hidden="true" className={one.pictureId ? 'pictured' : undefined}>
          <InTheLight one={one} />
        </span>
      ))}
      {hasNews && (
        <i className="dot">
          <span className="unseen">{copy.home.hasNews}</span>
        </i>
      )}
    </span>
  )
}

function InTheLight({ one: { id, name, callName, joined, pictureId } }: { one: Member }) {
  if (pictureId) return <Picture key={pictureId} id={pictureId} />
  if (!joined) return initialOf(callName ?? name)
  const { figure, rim } = lookOf({ id, callName })
  return <Puppet figure={figure} rim={rim} />
}
