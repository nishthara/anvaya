import type { CircleAtHome, CircleId, PersonId } from '@anvaya/shared'
import { circlesInOrder, useHome, useKept } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Ball } from '../parts/ball'
import { NotNow, Page } from '../parts/page'
import { StartCircle } from '../parts/start-circle'
import { goTo, Link } from '../router'

type Flow = ReturnType<typeof useHome>[1]

export function CirclesScreen() {
  const copy = useWords()
  const [state, flow] = useHome()
  // The circles that were there when the form was opened. One that comes later would push it down under a finger.
  const [before, setBefore] = useKept<CircleId[] | null>('circles.before', null)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { me, circles, pinning } = state.data
  const shown = before ? circles.filter(({ id }) => before.includes(id)) : circles
  return (
    <Page title={copy.circles.title} back="/" bar>
      <p className="soft">{circles.length === 0 ? copy.home.noCircles : copy.circles.order}</p>
      <p role="alert">{pinning.is === 'refused' && copy.circles.trouble[pinning.why]}</p>
      <ul className="lines">
        {circlesInOrder(shown).map((circle) => (
          <OneCircle key={circle.id} circle={circle} me={me.id} flow={flow} isBusy={pinning.is === 'working'} />
        ))}
      </ul>
      {before ? (
        <StartCircle
          done={({ id }) => {
            setBefore(null)
            goTo(`/circles/${id}`)
          }}
          seeCircles={() => {
            setBefore(null)
            void flow.open()
          }}
        />
      ) : (
        <button
          className="big quiet"
          onClick={() => {
            setBefore(circles.map(({ id }) => id))
          }}
          data-step="circles.start-another"
        >
          {circles.length === 0 ? copy.start.title : copy.circles.another}
        </button>
      )}
    </Page>
  )
}

interface One {
  circle: CircleAtHome
  me: PersonId
  flow: Flow
  isBusy: boolean
}

function OneCircle({ circle, me, flow, isBusy }: One) {
  const copy = useWords()
  const isPinned = circle.pinned !== null
  const { pin, pinned, pinIt, pinnedIt } = copy.circles
  return (
    <li className="row">
      <Link to={`/circles/${circle.id}`} className="row grow" data-step="circles.circle">
        <Ball circle={circle} me={me} hasNews={false} />
        <span className="grow">
          <b>{circle.name}</b>
          <br />
          <span className="small soft">
            {copy.circles.people({ count: circle.members.length })}
            {circle.hasNew && ` · ${copy.circles.new}`}
          </span>
        </span>
      </Link>
      <button
        className="chip"
        aria-label={(isPinned ? pinnedIt : pinIt)({ circle: circle.name })}
        aria-pressed={isPinned}
        aria-disabled={isBusy}
        onClick={() => void flow.pin(circle.id, !isPinned)}
        data-step="circle.pin"
      >
        {isPinned ? pinned : pin}
      </button>
    </li>
  )
}
