import type { CircleAtHome, PersonId } from '@anvaya/shared'
import { useState } from 'react'
import { circlesInOrder, useHome, useKept } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Ball } from '../parts/ball'
import { Icon } from '../parts/icons'
import { NotNow, Page } from '../parts/page'
import { StartCircle } from '../parts/start-circle'
import { goTo, Link } from '../router'

type Flow = ReturnType<typeof useHome>[1]

export function CirclesScreen() {
  const [state, flow] = useHome()
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  return <Circles {...state.data} flow={flow} />
}

type Seen = Extract<ReturnType<typeof useHome>[0], { show: 'ready' }>['data']

function Circles({ me, circles, pinning, flow }: Seen & { flow: Flow }) {
  const copy = useWords()
  const [isOpen, setIsOpen] = useKept('circles.start', false)
  // Those in sight when the form opened, or when the page did. One that comes later would push the form down.
  const [before, setBefore] = useState(circles)
  const shown = isOpen ? circles.filter(({ id }) => before.some((one) => one.id === id)) : circles
  return (
    <Page title={copy.circles.title} back="/" bar>
      <p className="soft">{shown.length === 0 ? copy.home.noCircles : copy.circles.order}</p>
      <p role="alert">{pinning.is === 'refused' && copy.circles.trouble[pinning.why]}</p>
      <ul className="lines">
        <Myself />
        {circlesInOrder(shown).map((circle) => (
          <OneCircle key={circle.id} circle={circle} me={me.id} flow={flow} isBusy={pinning.is === 'working'} />
        ))}
      </ul>
      {isOpen ? (
        <StartCircle
          done={({ id }) => {
            setIsOpen(false)
            goTo(`/circles/${id}`)
          }}
          close={() => {
            setIsOpen(false)
            void flow.open()
          }}
        />
      ) : (
        <button
          className="big quiet"
          onClick={() => {
            setBefore(circles)
            setIsOpen(true)
          }}
          data-step="circles.start-another"
        >
          {circles.length === 0 ? copy.start.title : copy.circles.another}
        </button>
      )}
    </Page>
  )
}

/** Always first. It is no circle, so there is nothing to pin. */
function Myself() {
  const [{ words, langs }] = useLanguage()
  return (
    <li className="row">
      <Link to="/just-me" className="row grow" data-step="just-me.open">
        <span className="ball" aria-hidden="true">
          <Icon name="lock" />
        </span>
        <span className="grow">
          <b lang={langs.justMe.title}>{words.justMe.title}</b>
          <br />
          <span className="small soft" lang={langs.justMe.onlyYou}>
            {words.justMe.onlyYou}
          </span>
        </span>
      </Link>
    </li>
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
