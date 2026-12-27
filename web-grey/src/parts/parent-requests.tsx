import type { ChildId, ParentRequest } from '@anvaya/shared'
import { offWhile, tickedOn, useParentRequests } from '../../../web/src/flows'
import type { Ticked } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { goTo } from '../router'
import { cameThen, useAtFirst } from './at-first'
import type { AtFirst, Came } from './at-first'

type Asked = ReturnType<typeof useParentRequests>
type Flow = Asked[1]

/** What a page has to know to show them where nothing moves under a finger. */
export interface Requests extends AtFirst<ChildId> {
  asked: Asked
}

export function useRequests(): Requests {
  const asked = useParentRequests()
  return { asked, ...useAtFirst(asked[0], ({ requests }) => requests.map(({ childId }) => childId)) }
}

export function ParentRequestsOf({ requests: given, came }: { requests: Requests; came: Came }) {
  const { asked, atFirst, answeredIn, answers } = given
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = asked
  const isAnswered = answeredIn === came
  if (state.show !== 'ready') return null
  const { requests, did, trouble, isWorking, isResting } = state.data
  const shown = requests.filter(({ childId }) => cameThen(atFirst, childId) === came)
  if (shown.length === 0 && !isAnswered) return null
  return (
    <>
      {shown.map((request) => (
        <Request
          key={request.childId}
          request={request}
          isWorking={isWorking}
          isResting={isResting}
          ticked={tickedOn(state.data, request)}
          flow={flow}
          answers={() => {
            answers(came)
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
  isResting: boolean
  ticked: Ticked
  flow: Flow
  answers: () => void
}

function Request({ request, isWorking, isResting, ticked, flow, answers }: RequestProps) {
  const { childId, name, askedBy, circles } = request
  const { isGuardian, on } = ticked
  const [{ words: copy, langs, tag }] = useLanguage()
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
              lang={circle === null ? (langs.request.closed ?? tag) : undefined}
              isOn={on.includes(circleId)}
              turn={(isOn) => {
                flow.tick(request, { isGuardian, on: isOn ? [...on, circleId] : on.filter((id) => id !== circleId) })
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
          flow.tick(request, { on, isGuardian: isOn })
        }}
        step="parent.guardian"
      />
      <button className="big" {...offWhile({ isWorking, isResting })} onClick={agree} data-step="parent.yes">
        {words.yes}
      </button>
      <button className="plain" {...offWhile({ isWorking, isResting })} onClick={refuse} data-step="parent.no">
        {words.no}
      </button>
    </section>
  )
}

interface TickProps {
  says: string
  /** When it isn't that of the card around it. */
  lang?: string | undefined
  isOn: boolean
  turn: (isOn: boolean) => void
  step: string
}
const Tick = ({ says, lang, isOn, turn, step }: TickProps) => (
  <label className="tick-box">
    <input
      type="checkbox"
      checked={isOn}
      onChange={({ target }) => {
        turn(target.checked)
      }}
      data-step={step}
    />
    <span className="grow" lang={lang}>
      {says}
    </span>
  </label>
)
