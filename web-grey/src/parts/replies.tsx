import type { Circle, HasReplies } from '@anvaya/shared'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useReplies } from '../../../web/src/flows'
import type { RepliesPage, ReplyLine } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link, useAddress } from '../router'
import { OneReply } from './one-reply'
import type { AboutReplies } from './one-reply'
import { PartNotNow } from './opens'
import { AlsoReport } from './taking-out'

/** `mayReply` is false where nobody is left who would read it. */
type InHere = Pick<Circle, 'id' | 'name'> & { mayReply: boolean }
type Seen = Pick<AboutReplies, 'me' | 'members' | 'sounds'>
/** A reply that comes into sight: the one they have just sent, or the last of somebody else's in that circle. */
export type Landing = { reply: 'mine' } | { reply: 'last'; circleId: string }
interface RepliesProps extends Seen {
  to: HasReplies
  /** Where it is shared, as far as they know. Where it isn't, nothing shows. */
  circles: InHere[]
  /** Nobody said so, so they are all the circles that this person is in. */
  isGuessed: boolean
  /** The page opens there. */
  landsAt: Landing | null
  /** What stands below. It comes with the replies, so nothing moves under a finger. */
  children: ReactNode
}

/** Right below a post, a letter or a memory: one part for each circle it is in, because a reply is seen in one circle only. */
export function Replies({ to, circles, isGuessed, landsAt, children, ...seen }: RepliesProps) {
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set())
  // Once they were there, what stands below stays, also when it is shared in one more circle.
  const [wasSettled, setWasSettled] = useState(false)
  const [there, setThere] = useState<ReadonlySet<string>>(new Set())
  if (!wasSettled && circles.every(({ id }) => settled.has(id))) setWasSettled(true)
  const settles = (id: string, isThere: boolean) => {
    setSettled((all) => new Set([...all, id]))
    setThere((all) => new Set([...[...all].filter((one) => one !== id), ...(isThere ? [id] : [])]))
  }
  const { loading } = useWords()
  const [isOver, end] = useEnds(landsAt !== null)
  return (
    <>
      {/* The page opens where that reply stands. Until that is known, nobody can tap what would move away. */}
      {landsAt && !wasSettled && !isOver && (
        <p role="status" className="until-there" data-step="replies.coming">
          {loading}
        </p>
      )}
      {circles.map((circle) => (
        <InCircle
          key={circle.id}
          to={to}
          circle={circle}
          isOneOfMore={there.size > 1}
          isWaiting={!wasSettled}
          landsAt={isOver ? null : landsAt}
          landed={end}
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

/** Nobody waits longer than that to use the page. */
const LONGEST_WAIT_MS = 3000
/**
 * When the page doesn't go to the reply any more: once it has, after a while, or when they have done something there
 * themselves. Then it would move away under their finger.
 */
function useEnds(goesThere: boolean): [isOver: boolean, end: () => void] {
  const [isOver, setIsOver] = useState(false)
  const end = useCallback(() => {
    setIsOver(true)
  }, [])
  useEffect(() => {
    if (!goesThere || isOver) return
    const timer = setTimeout(end, LONGEST_WAIT_MS)
    window.addEventListener('click', end, { capture: true })
    window.addEventListener('keydown', end, { capture: true })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('click', end, { capture: true })
      window.removeEventListener('keydown', end, { capture: true })
    }
  }, [goesThere, isOver, end])
  return [isOver, end]
}

type Address = Pick<RepliesProps, 'to' | 'circles'>
interface InCircleProps extends Seen, Pick<RepliesProps, 'to' | 'landsAt' | 'isGuessed'> {
  circle: RepliesProps['circles'][number]
  isOneOfMore: boolean
  /** The others haven't come yet. */
  isWaiting: boolean
  settles: (circleId: string, isThere: boolean) => void
  /** The reply is in sight. */
  landed: () => void
  address: Address
}

const PLACES = { post: 'posts', memory: 'memories', letter: 'letters' } as const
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
  landsAt,
  landed,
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
      {circle.mayReply && (
        <Link to={replyAt} className="big quiet" data-step="replies.reply">
          {isOneOfMore ? copy.replyIn({ circle: circle.name }) : copy.reply}
        </Link>
      )}{' '}
      {state.show === 'ready' ? (
        <List page={state.data} flow={flow} circle={circle} title={title} landsAt={landsAt} landed={landed} {...seen} />
      ) : (
        state.show !== 'gone' &&
        state.show !== 'not_found' && <PartNotNow show={state.show} again={() => void flow.open()} />
      )}
    </section>
  )
}

interface ListProps extends AboutReplies, Pick<RepliesProps, 'landsAt'>, Pick<InCircleProps, 'landed'> {
  title: string
}

function List({ page, flow, circle, title, landsAt, landed, ...seen }: ListProps) {
  const { replies: copy } = useWords()
  const { lines, more, isSomebodyNew } = page
  const list = useRef<HTMLUListElement>(null)
  const shows = () => {
    flow.showNew()
    // Its button goes, and whoever uses a keyboard goes on from the replies.
    list.current?.focus({ preventScroll: true })
  }
  const landing = lines.findLast(({ reply }) => {
    if (landsAt?.reply === 'mine') return reply?.author.personId === seen.me.id
    return landsAt?.circleId === circle.id && reply !== null && reply.author.personId !== seen.me.id
  })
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
            isLanding={line.id === landing?.id}
            landed={landed}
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

interface LineProps extends AboutReplies, Pick<InCircleProps, 'landed'> {
  line: ReplyLine
  isLanding: boolean
}

/** As high as it ever was, so what stands below stays where it is when a note goes, or the whole reply. */
function Line({ line, isLanding, landed, ...props }: LineProps) {
  const [{ words: copy, langs }] = useLanguage()
  const place = useRef<HTMLLIElement>(null)
  const gone = useRef<HTMLParagraphElement>(null)
  const [height, setHeight] = useState<number | undefined>(undefined)
  const [isUnsafe, setIsUnsafe] = useState(false)
  const isGone = line.reply === null
  const isTheirDoing = line.by !== null
  // Before anybody sees the page, or it would move away under a finger.
  useLayoutEffect(() => {
    if (!isLanding) return
    place.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
    landed()
  }, [isLanding, landed])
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
        {isUnsafe && <AlsoReport what={{ kind: 'post', id: line.id }} />}
      </li>
    )
  }
  return (
    <li ref={place} data-step="replies.one">
      <OneReply reply={line.reply} wasUnsafe={setIsUnsafe} {...props} />
    </li>
  )
}
