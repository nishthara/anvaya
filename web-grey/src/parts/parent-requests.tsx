import type { ChildId, ParentRequest } from '@anvaya/shared'
import { useState } from 'react'
import { useParentRequests } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { goTo } from '../router'

type Asked = ReturnType<typeof useParentRequests>
type Flow = Asked[1]

/** What a page has to know to show them where nothing moves under a finger. */
export interface Requests {
  asked: Asked
  /** Until then the page can't know what stands above everything else. Not any more when nobody could say. */
  isLoading: boolean
  /** The children whose requests were there when the page first showed. Later ones have their place at its end. */
  atFirst: ChildId[]
}

export function useRequests(): Requests {
  const asked = useParentRequests()
  const [state] = asked
  const [atFirst, setAtFirst] = useState<ChildId[] | null>(null)
  const isLoading = state.show === 'loading'
  // Whoever is signed out sees another page first.
  if (atFirst === null && !isLoading && state.show !== 'signed_out')
    setAtFirst(state.show === 'ready' ? state.data.requests.map(({ childId }) => childId) : [])
  return { asked, isLoading, atFirst: atFirst ?? [] }
}

/** For whoever is asked to look after a child too. */
export function ParentRequests() {
  const requests = useRequests()
  return (
    <>
      <ParentRequestsOf requests={requests} came="first" />
      <ParentRequestsOf requests={requests} came="later" />
    </>
  )
}

/** `first` belongs above everything else, and `later` at the end of the page, where it pushes nothing down. */
export function ParentRequestsOf({
  requests: { asked, atFirst },
  came,
}: {
  requests: Requests
  came: 'first' | 'later'
}) {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = asked
  /** What became of an answer is said where it was given. */
  const [isAnswered, setIsAnswered] = useState(false)
  if (state.show !== 'ready') return null
  const { requests, did, trouble, isWorking } = state.data
  const shown = requests.filter(({ childId }) => atFirst.includes(childId) === (came === 'first'))
  if (shown.length === 0 && !isAnswered) return null
  return (
    <>
      {shown.map((request) => (
        <Request
          key={request.childId}
          request={request}
          isWorking={isWorking}
          flow={flow}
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
  answers: () => void
}

function Request({ request: { childId, name, askedBy, circles }, isWorking, flow, answers }: RequestProps) {
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.request
  const [isGuardian, setIsGuardian] = useState(false)
  const [on, setOn] = useState<string[]>([])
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
                setOn(isOn ? [...on, circleId] : on.filter((id) => id !== circleId))
              }}
              step="parent.circle"
            />
          ))}
          <p className="small soft">{words.off({ name })}</p>
          {circles.some(({ isClosed }) => isClosed) && <p className="small soft">{words.waits}</p>}
        </>
      )}
      <Tick says={copy.children.guardian} isOn={isGuardian} turn={setIsGuardian} step="parent.guardian" />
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
