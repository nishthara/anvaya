import type { CircleId, Member, PersonId } from '@anvaya/shared'
import { useState } from 'react'
import { useCircle, useSomebodyNew } from '../../../web/src/flows'
import type { CirclePage } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { whenOf } from '../dates'
import { useCameBack } from '../parts/came-back'
import { Older } from '../parts/older'
import { CheckNote } from '../parts/check-note'
import { CirclesChildren } from '../parts/circles-children'
import { Face } from '../parts/face'
import { DaysFound, FindDay, NoDays } from '../parts/find-day'
import { NamingThem } from '../parts/naming'
import { NotNow, Page } from '../parts/page'
import { WrongName } from '../parts/something-wrong'
import { tagOf } from '../parts/tag'
import { SomebodysTag } from '../parts/somebodys-tag'
import { SomebodyNew } from '../parts/somebody-new'
import { TimelineCard } from '../parts/timeline'
import { Link } from '../router'

export function CircleScreen({ circleId }: { circleId: CircleId }) {
  const [state, flow] = useCircle(circleId)
  const newPeople = useSomebodyNew(circleId)
  // Whoever was signed out is asked about them only now.
  const again = () => void Promise.all([flow.open(), newPeople[1].open()])
  if (state.show !== 'ready') return <NotNow show={state.show} again={again} />
  // All at once, or a card pushes in where another button just was.
  if (newPeople[0].show === 'loading') return <NotNow show="loading" again={() => undefined} />
  const { me, circle, children } = state.data
  return (
    <Page title={circle.name} back="/" bar>
      <CheckNote check={circle.check} what={{ kind: 'circle', id: circle.id }} again={() => void flow.open()} />
      <SomebodyNew people={newPeople} />
      <People page={state.data} flow={flow} />
      <CirclesChildren circle={circle} items={children} me={me.id} />
      <Days page={state.data} flow={flow} />
      <Invite page={state.data} place="end" />
    </Page>
  )
}

interface PeopleProps {
  page: CirclePage
  flow: ReturnType<typeof useCircle>[1]
}
/** What has happened there, and what stands below it once somebody who comes back is where they were. */
function Days({ page, flow }: PeopleProps) {
  const [{ words: copy, tag }] = useLanguage()
  const { me, circle, timeline, more, search } = page
  const show = () => void flow.more()
  const isComingBack = useCameBack({ timeline, more, show })
  return (
    <>
      <section className="col">
        <h2>{copy.circle.happened}</h2>
        <FindDay find={(wanted) => void flow.find(wanted)} />
        <DaysFound page={page} flow={flow} />
        <NoDays page={page} none={copy.circle.none} />
        <ol className="col roomy">
          {timeline.map((item) => (
            <TimelineCard
              key={item.entry.id}
              list={`/circles/${circle.id}`}
              {...{ item, circle, me: me.id, ...whenOf(item.entry, search.by, tag) }}
            />
          ))}
        </ol>
        {!isComingBack && <Older more={more} show={show} />}
      </section>
      {!isComingBack && <WrongName kind="circle" id={circle.id} />}
    </>
  )
}

/** Only for comfort. The backend decides who may. */
const runsIt = ({ circle: { members }, me }: CirclePage) =>
  members.some(({ id, role }) => id === me.id && role === 'core')

/** For whoever may run it only since they are here, it stands at the end, or what is below it would move. */
function Invite({ page, place }: { page: CirclePage; place: 'usual' | 'end' }) {
  const copy = useWords()
  const [ranItAtFirst] = useState(runsIt(page))
  if (place === 'usual' ? !ranItAtFirst : ranItAtFirst || !runsIt(page)) return null
  return (
    <Link to={`/circles/${page.circle.id}/invite`} className="big quiet" data-step="invite.open">
      {copy.invite.open}
    </Link>
  )
}

/** Whose card is open, and what it offers since then: nothing comes or goes in it under a finger. */
interface Tapped {
  id: PersonId
  isCore: boolean
  mayCorrect: boolean
}

function People({ page, flow }: PeopleProps) {
  const { id: circleId, members } = page.circle
  const me = page.me.id
  const copy = useWords()
  const [chosen, setChosen] = useState<Tapped | null>(null)
  const tapped = members.find(({ id }) => id === chosen?.id)
  const isCore = runsIt(page)
  return (
    <section className="col">
      <h2>{copy.circle.people}</h2>
      <ul className="people">
        {members.map((one) => (
          <li key={one.id}>
            {one.id === me ? (
              <Somebody one={one} isMe />
            ) : (
              <button
                aria-expanded={chosen?.id === one.id}
                onClick={() => {
                  setChosen(chosen?.id === one.id ? null : { id: one.id, isCore, mayCorrect: isCore && !one.joined })
                }}
                data-step="circle.person"
              >
                <Somebody one={one} isMe={false} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {chosen && tapped && (
        <div className="card outlined">
          <b>{tapped.callName ?? tapped.name}</b>
          <SomebodysTag
            key={tapped.id}
            one={tapped}
            isCore={chosen.isCore}
            runsItNow={isCore}
            tagOff={page.tagOff}
            takeOff={(id) => void flow.takeOffTag(id)}
          />
          <Link to={`/post?circle=${circleId}&person=${tapped.id}`} className="big quiet" data-step="post.open-to-one">
            {copy.toOne.write({ name: tapped.callName ?? tapped.name })}
          </Link>
          <NamingThem
            key={`naming-${tapped.id}`}
            one={tapped}
            mayCorrect={chosen.mayCorrect}
            isCore={isCore}
            named={page.named}
            flow={flow}
          />
          <WrongName kind="person" id={tapped.id} hasPicture={tapped.pictureId !== null} />
        </div>
      )}
      <Link to={`/post?circle=${circleId}`} className="big" data-step="post.open">
        {copy.post.open}
      </Link>
      {members.length > 1 && (
        <Link to={`/ask?circle=${circleId}`} className="big quiet">
          {copy.circle.ask}
        </Link>
      )}
      <Link to={`/circles/${circleId}/aloud`} className="big quiet" data-step="aloud.open">
        {copy.aloud.open}
      </Link>
      <Invite page={page} place="usual" />
      <Link to={`/circles/${circleId}/who`} className="plain" data-step="tag.open">
        {copy.tag.open}
      </Link>
      <Link to={`/circles/${circleId}/care`} className="plain" data-step="care.open">
        {copy.care.title}
      </Link>
      <Link to={`/circles/${circleId}/words`} className="plain" data-step="words.open">
        {copy.ourWords.title}
      </Link>
    </section>
  )
}

function Somebody({ one: { id, name, callName, joined, tag, pictureId }, isMe }: { one: Member; isMe: boolean }) {
  const copy = useWords()
  return (
    <>
      <Face who={joined ? { id, callName } : undefined} name={callName ?? name} picture={pictureId} size="large" />
      <b>{callName ?? name}</b>
      <span className="soft">{isMe ? copy.circle.you : !joined && copy.circle.notJoined}</span>
      {tag && <span className="soft">{tagOf(tag, copy)}</span>}
    </>
  )
}
