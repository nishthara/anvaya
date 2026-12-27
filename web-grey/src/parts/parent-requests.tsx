import type { ChildId, ParentRequest } from '@anvaya/shared'
import { useState } from 'react'
import { useParentRequests } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { goTo } from '../router'
import { cameThen, useAtFirst } from './at-first'
import type { AtFirst, Came } from './at-first'

type Asked = ReturnType<typeof useParentRequests>
type Flow = Asked[1]

/** What they have ticked, and not said yes to yet. */
interface Ticked {
  isGuardian: boolean
  on: string[]
}
const NOTHING_TICKED: Ticked = { isGuardian: false, on: [] }

/** What a page has to know to show them where nothing moves under a finger. */
export interface Requests extends AtFirst<ChildId> {
  asked: Asked
  ticked: Record<ChildId, Ticked>
  tick: (childId: ChildId, ticked: Ticked) => void
}

export function useRequests(): Requests {
  const asked = useParentRequests()
  const [ticked, tick] = useTicked(asked[0])
  return { asked, ticked, tick, ...useAtFirst(asked[0], ({ requests }) => requests.map(({ childId }) => childId)) }
}

/** The requests are covered after a minute without a connection. What was ticked waits here, but only for that request. */
function useTicked(state: Asked[0]) {
  const [ticked, setTicked] = useState<Requests['ticked']>({})
  const isGone = (childId: string) =>
    state.show === 'signed_out' ||
    (state.show === 'ready' && !state.data.requests.some((request) => request.childId === childId))
  const still = Object.entries(ticked).filter(([childId]) => !isGone(childId))
  if (still.length < Object.keys(ticked).length) setTicked(Object.fromEntries(still))
  const tick: Requests['tick'] = (childId, now) => {
    setTicked((before) => ({ ...before, [childId]: now }))
  }
  return [ticked, tick] as const
}

export function ParentRequestsOf({
  requests: { asked, atFirst, ticked, tick },
  came,
}: {
  requests: Requests
  came: Came
}) {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = asked
  /** What became of an answer is said where it was given. */
  const [isAnswered, setIsAnswered] = useState(false)
  if (state.show !== 'ready') return null
  const { requests, did, trouble, isWorking } = state.data
  const shown = requests.filter(({ childId }) => cameThen(atFirst, childId) === came)
  if (shown.length === 0 && !isAnswered) return null
  return (
    <>
      {shown.map((request) => (
        <Request
          key={request.childId}
          request={request}
          isWorking={isWorking}
          flow={flow}
          ticked={ticked[request.childId] ?? NOTHING_TICKED}
          tick={(now) => {
            tick(request.childId, now)
          }}
          answers={() => {
            setIsAnswered(true)
          }}
        />
      ))}
      <p role="alert" lang={trouble ? langs.request.trouble[trouble] : undefined}>
        {isAnswered && trouble && copy.request.trouble[trouble]}
      </p>
      <p role="status" lang={langs.request.refused}>
        {isAnswered && did?.is === 'refused' && copy.request.refused}
      </p>
    </>
  )
}

interface RequestProps {
  request: ParentRequest
  isWorking: boolean
  flow: Flow
  ticked: Ticked
  tick: (ticked: Ticked) => void
  answers: () => void
}

function Request({ request, isWorking, flow, ticked, tick, answers }: RequestProps) {
  const { childId, name, askedBy, circles } = request
  const { isGuardian, on } = ticked
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.request
  // Only what is shown now. A circle may have gone since they switched it on.
  const circleIds = circles.map(({ circleId }) => circleId).filter((id) => on.includes(id))
  const agree = () => {
    answers()
    void flow.agree(childId, { isGuardian, circleIds }).then((worked) => {
      if (worked) goTo(`/children/${childId}`)
    })
  }
  const refuse = () => {
    answers()
    void flow.refuse(childId)
  }
  return (
    <section className="card outlined" lang={langs.request.text} data-step="parent.request">
      <h2>{words.title({ who: askedBy.name ?? copy.somebody, name })}</h2>
      <p>{words.text}</p>
      {circles.length > 0 && (
        <>
          <b>{words.circles({ name })}</b>
          {circles.map(({ circleId, name: circle }) => (
            <Tick
              key={circleId}
              says={circle ?? words.closed}
              isOn={on.includes(circleId)}
              turn={(isOn) => {
                tick({ ...ticked, on: isOn ? [...on, circleId] : on.filter((id) => id !== circleId) })
              }}
              step="parent.circle"
            />
          ))}
          <p className="small soft">{words.off({ name })}</p>
          {circles.some(({ isClosed }) => isClosed) && <p className="small soft">{words.waits}</p>}
        </>
      )}
      <Tick
        says={copy.children.guardian}
        isOn={isGuardian}
        turn={(isOn) => {
          tick({ ...ticked, isGuardian: isOn })
        }}
        step="parent.guardian"
      />
      <button className="big" disabled={isWorking} onClick={agree} data-step="parent.yes">
        {words.yes}
      </button>
      <button className="plain" disabled={isWorking} onClick={refuse} data-step="parent.no">
        {words.no}
      </button>
    </section>
  )
}

interface TickProps {
  says: string
  isOn: boolean
  turn: (isOn: boolean) => void
  step: string
}
const Tick = ({ says, isOn, turn, step }: TickProps) => (
  <label className="tick-box">
    <input
      type="checkbox"
      checked={isOn}
      onChange={({ target }) => {
        turn(target.checked)
      }}
      data-step={step}
    />
    <span className="grow">{says}</span>
  </label>
)
