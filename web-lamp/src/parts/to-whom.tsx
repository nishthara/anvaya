import type { PostingState, Reader } from '../../../web/src/flows'
import { Link } from '../../../web-grey/src/router'
import { useLanguage, useWords } from '../copy'
import { Puppet } from '../puppets/puppet'
import { figureOf } from '../puppets/who'
import type { PostingFlow, Writing } from '../screens/post'

const WAYS = ['everybody', 'one'] as const

/** Everybody in the circle, or one person there. */
export function ToWhom({ state, flow }: { state: Writing; flow: PostingFlow }) {
  const { toOne } = useWords()
  const { to, circles, chosen, sentTo, me } = state
  const others = circles.filter(({ id }) => chosen.includes(id)).flatMap(({ members }) => members)
  if (to === 'everybody' && !others.some(({ id }) => id !== me.id)) return null
  return (
    <div role="group" aria-label={toOne.title} className="stack">
      <h2>{toOne.title}</h2>
      <div className="choices">
        {WAYS.map((one) => (
          <button
            key={one}
            className="choice"
            aria-pressed={to === one}
            disabled={sentTo.length > 0}
            onClick={() => {
              flow.sendTo(one)
            }}
            data-step={`post.to-${one}`}
          >
            {toOne[one]}
          </button>
        ))}
      </div>
      {to === 'one' && <Readers state={state} choose={flow.chooseReader} />}
      <About state={state} isThem={flow.isThem} />
    </div>
  )
}

interface ReadersProps {
  state: Writing
  choose: PostingFlow['chooseReader']
}
/** The light goes to whom they choose. Whoever hasn't joined stands there too, and what works for them stands below. */
function Readers({ state: { readers, reader, chosen }, choose }: ReadersProps) {
  const { toOne } = useWords()
  return (
    <>
      <div role="group" aria-label={toOne.whom} className="who">
        {readers.map(({ personId, name, may }) => (
          <button
            key={personId}
            aria-pressed={personId === reader?.personId}
            disabled={may === 'not_joined'}
            onClick={() => {
              choose(personId)
            }}
            data-step="post.reader"
          >
            <span className="spot">
              <Puppet figure={figureOf({ id: personId, callName: name })} />
            </span>
            <span className="name">{name}</span>
          </button>
        ))}
      </div>
      {readers
        .filter(({ may }) => may === 'not_joined')
        .map((one) => (
          <Instead key={one.personId} one={one} circleId={chosen[0] ?? ''} />
        ))}
    </>
  )
}

/** What works for somebody who hasn't joined. Only whoever runs the circle can do either. */
function Instead({ one: { personId, name, instead }, circleId }: { one: Reader; circleId: string }) {
  const { toOne } = useWords()
  if (instead === null) return <p className="soft">{toOne.notJoined({ name })}</p>
  const isLink = instead === 'link'
  return (
    <div className="stack tight" data-step="post.instead">
      <p className="soft">{isLink ? toOne.askInstead({ name }) : toOne.inviteFirst({ name })}</p>
      <Link to={isLink ? `/ask?circle=${circleId}&person=${personId}` : `/circles/${circleId}/invite`} className="word">
        {isLink ? toOne.ask({ name }) : toOne.invite({ name })}
      </Link>
    </div>
  )
}

/** Before it goes: who will know of it, or why it can't go. */
function About({ state, isThem }: { state: Writing; isThem: PostingFlow['isThem'] }) {
  const [{ words: copy, langs }] = useLanguage()
  const { reader, notAllowed } = state
  if (!reader) return null
  const { name, may } = reader
  // With their yes to a child, everybody in the circle sees the nickname.
  const asksForYes = notAllowed.some(({ needsMyYes }) => needsMyYes)
  if (may === 'no' || may === 'blocked') return <NotToThem state={state} isThem={isThem} />
  return (
    <>
      {!asksForYes && (
        <p lang={langs.toOne.only} data-step="post.only">
          {copy.toOne.only({ name })}
        </p>
      )}
      <WhoIsIt state={state} isThem={isThem} />
    </>
  )
}

type Asks = Pick<Extract<PostingState, { show: 'writing' | 'shared' }>, 'reader' | 'answering' | 'notAnswered'>
interface AsksProps {
  state: Asks
  isThem: PostingFlow['isThem']
}

/** Why it can't go. A no by mistake can be put right for as long as this page is open. */
export function NotToThem({ state: { reader, answering, notAnswered }, isThem }: AsksProps) {
  const [{ words: copy, langs }] = useLanguage()
  if (reader?.may !== 'no' && reader?.may !== 'blocked') return null
  const { name, may, wasNoHere } = reader
  const which = may === 'no' ? 'saidNo' : 'blocked'
  return (
    <div className="plainly">
      <p role="status" lang={langs.toOne[which]} data-step="post.not-to-them">
        {copy.toOne[which]({ name })}
      </p>
      {may === 'no' && wasNoHere && (
        <>
          <p role="alert">{notAnswered && copy.toOne.notAnswered}</p>
          <button
            className="word"
            lang={langs.toOne.itIs}
            disabled={answering}
            onClick={() => void isThem(true)}
            data-step="post.is-them"
          >
            {copy.toOne.itIs({ name })}
          </button>
        </>
      )}
    </div>
  )
}

/** Somebody who took a place that was kept. Their letter waits for the answer, before it goes and afterwards. */
export function WhoIsIt({ state, isThem }: AsksProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { reader, answering, notAnswered } = state
  if (reader?.may !== 'ask') return null
  const { name } = reader
  const { text, yes, no } = copy.aloud.confirm
  return (
    <section className="plainly" lang={langs.toOne.waits}>
      <p>{copy.toOne.waits({ name })}</p>
      <p className="soft">{text({ name })}</p>
      <p role="alert">{notAnswered && copy.toOne.notAnswered}</p>
      <button className="press other" disabled={answering} onClick={() => void isThem(true)} data-step="post.is-them">
        {yes({ name })}
      </button>
      <button className="word" disabled={answering} onClick={() => void isThem(false)} data-step="post.not-them">
        {no({ name })}
      </button>
    </section>
  )
}
