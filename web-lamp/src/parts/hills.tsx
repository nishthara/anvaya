import type { CircleAtHome, Member } from '@anvaya/shared'
import type { Home } from '../../../web/src/flows'
import type { Gone } from '../../../web-grey/src/as-opened'
import { useWords } from '../../../web-grey/src/copy'
import { onRing } from '../../../web-grey/src/ring'
import { Link } from '../../../web-grey/src/router'
import { Puppet } from '../puppets/puppet'
import { lookOf } from '../puppets/who'
import { Face, initialOf } from './face'
import { itsPlace } from './stage'

/** More of them wouldn't fit on one hill. */
const MOST = 6

interface HillsProps {
  me: Home['me']
  circles: CircleAtHome[]
  gone: Gone
}

/** Whoever looks stands on the first hill, alone in a light. Behind it each circle has a hill of its own. */
export function Hills({ me, circles, gone }: HillsProps) {
  const copy = useWords()
  const { shown, more } = onRing(circles)
  return (
    <nav className="hills" aria-label={copy.circles.title}>
      <Link to="/just-me" className="hill you" data-step="just-me.open">
        <Face who={{ id: me.id, callName: null }} name={me.name} picture={me.pictureId} size="large" />
        <b>{copy.justMe.you}</b>
        <span className="unseen"> · {copy.justMe.title}</span>
      </Link>
      {shown.map(({ id, name, hasNew, members }) => (
        <Link
          key={id}
          to={`/circles/${id}`}
          className={`hill${itsPlace(gone.other(id))}`}
          data-step={gone.other(id) ? undefined : 'circle.open'}
        >
          <span className="row">
            <b className="grow name">{name}</b>
            {hasNew && (
              <>
                <i className="dot" />
                <span className="unseen">{copy.home.hasNews}</span>
              </>
            )}
          </span>
          <span className="family" aria-hidden="true">
            {members.slice(0, MOST).map((one) => (
              <OnAHill key={one.id} one={one} />
            ))}
          </span>
        </Link>
      ))}
      {more > 0 && (
        <Link to="/circles" className="hill">
          <b>{copy.home.all({ count: circles.length })}</b>
        </Link>
      )}
    </nav>
  )
}

/** Whoever has chosen a picture is seen with it, here too. */
function OnAHill({ one: { id, name, callName, joined, pictureId } }: { one: Member }) {
  if (!joined) return <span className="not-there-yet">{initialOf(callName ?? name)}</span>
  if (pictureId) return <Face name={callName ?? name} picture={pictureId} />
  const { figure, rim } = lookOf({ id, callName })
  return <Puppet figure={figure} rim={rim} />
}
