import type { Circle, HasReplies } from '@anvaya/shared'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useReplies } from '../../../web/src/flows'
import type { RepliesPage, ReplyLine } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link, useAddress } from '../router'
import { OneReply } from './one-reply'
import type { AboutReplies } from './one-reply'
import { PartNotNow } from './opens'

type Seen = Pick<AboutReplies, 'me' | 'members' | 'sounds'>
interface RepliesProps extends Seen {
  to: HasReplies
  /** Where it is shared, as far as they know. Where it isn't, nothing shows. */
  circles: Pick<Circle, 'id' | 'name'>[]
  /** Nobody said so, so they are all the circles that this person is in. */
  isGuessed: boolean
  /** They have just sent one, so it comes into sight. */
  hasSent: boolean
  /** What stands below. It comes with the replies, so nothing moves under a finger. */
  children: ReactNode
}

/** Right below a post or a memory: one part for each circle it is in, because a reply is seen in one circle only. */
export function Replies({ to, circles, isGuessed, hasSent, children, ...seen }: RepliesProps) {
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set())
  // Once they were there, what stands below stays, also when it is shared in one more circle.
  const [wasSettled, setWasSettled] = useState(false)
  const [there, setThere] = useState<ReadonlySet<string>>(new Set())
  if (!wasSettled && circles.every(({ id }) => settled.has(id))) setWasSettled(true)
  const settles = (id: string, isThere: boolean) => {
    setSettled((all) => new Set([...all, id]))
    setThere((all) => new Set([...[...all].filter((one) => one !== id), ...(isThere ? [id] : [])]))
  }
  return (
    <>
      {circles.map((circle) => (
        <InCircle
          key={circle.id}
          to={to}
          circle={circle}
          isOneOfMore={there.size > 1}
          isWaiting={!wasSettled}
          hasSent={hasSent}
          settles={settles}
          address={{ to, circles: circles.filter(({ id }) => there.has(id)) }}
          isGuessed={isGuessed}
          {...seen}
        />
      ))}
      {wasSettled && children}
    </>
  )
}

type Address = Pick<RepliesProps, 'to' | 'circles'>
interface InCircleProps extends Seen, Pick<RepliesProps, 'to' | 'hasSent' | 'isGuessed'> {
  circle: RepliesProps['circles'][number]
  isOneOfMore: boolean
  /** The others haven't come yet. */
  isWaiting: boolean
  settles: (circleId: string, isThere: boolean) => void
  address: Address
}

const PLACES = { post: 'posts', memory: 'memories' } as const
interface Around {
  /** Where it is shown, as far as the page knew. */
  circleIds: readonly string[]
  /** Where "back" led from there. */
  from: string | null
}
const asked = ({ circleIds, from }: Around) =>
  new URLSearchParams([...circleIds.map((id) => ['in', id]), ...(from === null ? [] : [['from', from]])]).toString()
export const thingAddress = ({ kind, id }: HasReplies, around: Around) => `/${PLACES[kind]}/${id}?${asked(around)}`
/** The first circle is where the reply goes. */
function useReplyAddress({ to: { kind, id }, circles }: Address, circleId: string): string {
  const from = new URL(useAddress(), window.location.origin).searchParams.get('from')
  const others = circles.map((circle) => circle.id).filter((one) => one !== circleId)
  return `/${PLACES[kind]}/${id}/reply?${asked({ circleIds: [circleId, ...others], from })}`
}

/** While a guessed one doesn't answer, nobody knows whether it is there. */
const isShown = (show: ReturnType<typeof useReplies>[0]['show'], isGuessed: boolean) =>
  show === 'ready' || (!isGuessed && show !== 'not_found' && show !== 'gone')

function InCircle({
  to,
  circle,
  isOneOfMore,
  isWaiting,
  settles,
  address,
  hasSent,
  isGuessed,
  ...seen
}: InCircleProps) {
  const { replies: copy } = useWords()
  const [state, flow] = useReplies(to, circle.id)
  const { show } = state
  const isThere = isShown(show, isGuessed)
  const replyAt = useReplyAddress(address, circle.id)
  const tell = useRef(settles)
  useEffect(() => {
    if (show !== 'loading') tell.current(circle.id, isThere)
  }, [show, isThere, circle.id])
  if (isWaiting || !isThere) return null
  const title = isOneOfMore ? copy.titleIn({ circle: circle.name }) : copy.title
  return (
    <section className="col" aria-label={title} data-step="replies.of">
      <Link to={replyAt} className="big quiet" data-step="replies.reply">
        {isOneOfMore ? copy.replyIn({ circle: circle.name }) : copy.reply}
      </Link>
      {state.show === 'ready' ? (
        <List page={state.data} flow={flow} circle={circle} title={title} hasSent={hasSent} {...seen} />
      ) : (
        state.show !== 'gone' &&
        state.show !== 'not_found' && <PartNotNow show={state.show} again={() => void flow.open()} />
      )}
    </section>
  )
}

interface ListProps extends AboutReplies, Pick<RepliesProps, 'hasSent'> {
  title: string
}

function List({ page, flow, circle, title, hasSent, ...seen }: ListProps) {
  const { replies: copy } = useWords()
  const { lines, more, isSomebodyNew } = page
  const list = useRef<HTMLUListElement>(null)
  const shows = () => {
    flow.showNew()
    // Its button goes, and whoever uses a keyboard goes on from the replies.
    list.current?.focus({ preventScroll: true })
  }
  const mine = hasSent ? lines.findLast(({ reply }) => reply?.author.personId === seen.me.id)?.id : undefined
  return (
    <>
      {lines.length > 0 && <h2>{title}</h2>}
      <Earlier more={more} show={() => void flow.more()} />
      <ul ref={list} tabIndex={-1} className="replies">
        {lines.map((line) => (
          <Line
            key={line.id}
            line={line}
            page={page}
            flow={flow}
            circle={circle}
            isJustSent={line.id === mine}
            {...seen}
          />
        ))}
      </ul>
      {/* Its place is kept, so that nothing below moves when somebody replies. */}
      <div className="kept-free">
        <div role="status">
          {isSomebodyNew && (
            <button className="plain" onClick={shows} data-step="replies.show-new">
              {copy.somebodyNew}
            </button>
          )}
        </div>
      </div>
    </>
  )
}

function Earlier({ more, show }: { more: RepliesPage['more']; show: () => void }) {
  const { replies: copy } = useWords()
  if (more === 'none') return null
  return (
    <>
      <p role="alert">{more === 'failed' && copy.earlierFailed}</p>
      <button className="plain" disabled={more === 'loading'} onClick={show} data-step="replies.earlier">
        {more === 'loading' ? copy.loadingEarlier : copy.earlier}
      </button>
    </>
  )
}

interface LineProps extends AboutReplies {
  line: ReplyLine
  isJustSent: boolean
}

/** As high as it ever was, so what stands below stays where it is when a note goes, or the whole reply. */
function Line({ line, isJustSent, ...props }: LineProps) {
  const [{ words: copy, langs }] = useLanguage()
  const place = useRef<HTMLLIElement>(null)
  const gone = useRef<HTMLParagraphElement>(null)
  const [height, setHeight] = useState<number | undefined>(undefined)
  const isGone = line.reply === null
  const isTheirDoing = line.by !== null
  useEffect(() => {
    if (isJustSent) place.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [isJustSent])
  // The button they tapped is gone. So whoever uses a keyboard goes on from here.
  useEffect(() => {
    if (isTheirDoing) gone.current?.focus({ preventScroll: true })
  }, [isTheirDoing])
  // Measured while it is there, for when it isn't.
  useEffect(() => {
    if (isGone || !place.current) return
    const watching = new ResizeObserver(([seen]) => {
      setHeight(seen?.borderBoxSize[0]?.blockSize)
    })
    watching.observe(place.current)
    return () => {
      watching.disconnect()
    }
  }, [isGone])
  if (line.reply === null) {
    return (
      <li style={{ minHeight: height }}>
        <p ref={gone} tabIndex={-1} role="status" className="small soft" data-step="replies.gone">
          {line.by === 'deleted' && copy.replies.deleted}
          {line.by === 'taken_out' && <span lang={langs.takenDown.take.done}>{copy.takenDown.take.done}</span>}
        </p>
      </li>
    )
  }
  return (
    <li ref={place} data-step="replies.one">
      <OneReply reply={line.reply} {...props} />
    </li>
  )
}
