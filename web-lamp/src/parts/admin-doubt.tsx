import type { Doubt } from '@anvaya/shared'
import type { AdminState, useAdmin } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../../../web-grey/src/dates'
import { BecauseChips } from './admin-because'
import { AdminTroubleNote } from './admin-trouble'
import { Page } from './page'

type Flow = ReturnType<typeof useAdmin>[1]
interface DoubtProps {
  state: Extract<AdminState, { show: 'doubt' }>
  flow: Flow
}

/** Those that wait, and folded away those that were decided, because that can be undone. */
export function AdminDoubts({ doubts, isWorking, flow }: { doubts: Doubt[]; isWorking: boolean; flow: Flow }) {
  const [{ words: copy, langs }] = useLanguage()
  const card = (one: Doubt) => <Card key={one.id} one={one} isWorking={isWorking} choose={flow.chooseDoubt} />
  const before = doubts.filter(({ decision }) => decision !== 'waiting')
  return (
    <>
      {doubts.filter(({ decision }) => decision === 'waiting').map(card)}
      {before.length > 0 && (
        <details className="fold">
          <summary lang={langs.admin.doubt.before} data-step="admin.doubts-before">
            {copy.admin.doubt.before}
          </summary>
          <div className="stack">{before.map(card)}</div>
        </details>
      )}
    </>
  )
}

interface CardProps {
  one: Doubt
  isWorking: boolean
  choose: Flow['chooseDoubt']
}
function Card({ one, isWorking, choose }: CardProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  return (
    <button
      className="plainly"
      disabled={isWorking}
      onClick={() => {
        choose(one.id)
      }}
      lang={langs.admin.doubt.title}
      data-step="admin.doubt"
    >
      <b>{copy.admin.doubt.title}</b>
      <span className="small soft">{arrived(one.openedAt, copy.dates, tag)}</span>
    </button>
  )
}

/** It says nothing of the child, and names nobody before they ask. */
export function AdminDoubt({ state, flow }: DoubtProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { one, trouble } = state
  const words = copy.admin.doubt
  return (
    <Page quiet title={words.title} heading={<span lang={langs.admin.doubt.title}>{words.title}</span>}>
      <div className="stack roomy" lang={langs.admin.doubt.text.said_no}>
        <p>{one.somebodySaidNo ? words.text.said_no : words.text.nobody_said}</p>
        <p data-step="admin.doubt-is">{howItIs(one, words)}</p>
        <AdminTroubleNote why={trouble} />
        <Who state={state} flow={flow} />
        {!one.isGone && <Decide state={state} flow={flow} />}
        <button className="word" onClick={() => void flow.back()} data-step="admin.back">
          {copy.admin.back}
        </button>
      </div>
    </Page>
  )
}

type DoubtWords = ReturnType<typeof useLanguage>[0]['words']['admin']['doubt']
const howItIs = ({ isGone, isShown }: Doubt, { gone, is }: DoubtWords) =>
  isGone ? gone : isShown ? is.child_shown : is.child_hidden

function Decide({ state: { one, isWorking }, flow }: DoubtProps) {
  const [{ words: copy }] = useLanguage()
  const { open, closed, later } = copy.admin.doubt
  if (!one.mayDecide) return <p>{copy.admin.notYours}</p>
  return (
    <div className="stack">
      <button
        className="press"
        disabled={isWorking}
        onClick={() => void flow.decide('closed')}
        data-step="admin.child-closed"
      >
        {closed}
      </button>
      <button
        className="press other"
        disabled={isWorking}
        onClick={() => void flow.decide('open')}
        data-step="admin.child-open"
      >
        {open}
      </button>
      <p className="small soft">{later}</p>
    </div>
  )
}

function Who({ state: { whose, isWorking }, flow }: DoubtProps) {
  const [{ words: copy }] = useLanguage()
  const { who, as, never } = copy.admin.doubt
  if (!whose) {
    return (
      <details className="fold">
        <summary data-step="admin.who">{who}</summary>
        <div className="stack">
          <p>{copy.admin.whose.text}</p>
          <BecauseChips isWorking={isWorking} choose={flow.askWhose} />
        </div>
      </details>
    )
  }
  return (
    <section className="plainly" data-step="admin.who-said">
      <h2>{who}</h2>
      {whose.map((one) => (
        <p key={`${one.as} ${one.personId}`}>
          <span className="small soft">{as[one.as]}</span>
          <br />
          <b>{one.name}</b>
          <br />
          {one.email ?? copy.admin.whose.noEmail}
        </p>
      ))}
      <p>
        <b>{never}</b>
      </p>
    </section>
  )
}
