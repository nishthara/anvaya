import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { inMessage, offWhile, takeOut } from '../../../web/src/flows'
import type { InIt, InMessage } from '../../../web/src/flows'
import { useWords } from '../copy'
import type { Said } from '../copy'
import { Icon } from './icons'
import { clock } from './talk'

const ICONS = { say: 'microphone', write: 'pen', picture: 'picture', page: 'page' } as const
const WAY_OF = { voice: 'say', words: 'write', picture: 'picture', video: 'picture', page: 'page' } as const
export type Way = keyof typeof ICONS

interface InYourMessageProps {
  /** Above the list. */
  title: string
  has: InMessage
  flow: Parameters<typeof takeOut>[0]
  ways: readonly Way[]
  way: Way
  choose: (way: Way) => void
  isSending: boolean
  /** Which flow this is part of. It begins the names of the steps. */
  part: 'post' | 'reply'
}

/** All that is in what they are about to send, whichever way is open, and below it the ways to add more. */
export function InYourMessage({ title, has, flow, ways, way, choose, isSending, part }: InYourMessageProps) {
  const { post: copy } = useWords()
  const inIt = inMessage(has)
  const more = useRef<HTMLHeadingElement>(null)
  const room = usePushesUp(inIt.map(({ is }) => is).join())
  const [isResting, rest] = useRest()
  const [asked, setAsked] = useState<Asked | null>(null)
  // It went some other way, and the next one of its kind begins anew.
  if (asked && !inIt.some(({ is }) => is === asked.of)) setAsked(null)
  const off = offWhile({ isWorking: isSending, isResting })

  const takesOut = (one: InIt) => {
    takeOut(flow, one)
    setAsked(null)
    rest()
    // Its button goes with it, and a keyboard would begin at the top of the page again.
    more.current?.focus({ preventScroll: true })
  }
  const line = (one: InIt) => {
    const isAsked = asked?.of === one.is
    return (
      <li key={one.is}>
        <div className="row" data-step={`${part}.in-it`}>
          <Icon name={ICONS[WAY_OF[one.is]]} />
          <span className={one.is === 'words' ? 'grow one-line' : 'grow'}>{textOf(one, copy)}</span>
          {!(isAsked && asked.isOpen) && (
            <button
              className="plain"
              autoFocus={isAsked}
              aria-label={copy.takeOut({ what: shortOf(one, copy) })}
              {...off}
              onClick={() => {
                if (!isGoneForGood(one)) {
                  takesOut(one)
                  return
                }
                setAsked({ of: one.is, isOpen: true })
                rest()
              }}
              data-step={`${part}.take-out`}
            >
              {copy.remove}
            </button>
          )}
        </div>
        {isAsked && asked.isOpen && isGoneForGood(one) && (
          <Question
            asks={copy.takesOut[one.is]}
            off={off}
            yes={() => {
              takesOut(one)
            }}
            no={() => {
              setAsked({ of: one.is, isOpen: false })
            }}
            part={part}
          />
        )}
      </li>
    )
  }

  return (
    <div className="col">
      <div ref={room} className="in-message">
        {inIt.length > 0 && (
          <section aria-label={title} data-step={`${part}.message`}>
            <h2>{title}</h2>
            <ul>{inIt.map(line)}</ul>
          </section>
        )}
        <p role="status" className="unseen">
          {inIt.length > 0 && `${title}: ${inIt.map((one) => shortOf(one, copy)).join(', ')}`}
        </p>
      </div>
      <h2 ref={more} tabIndex={-1} id={`${part}-how`} data-step={`${part}.how`}>
        {inIt.length === 0 ? copy.how : copy.addMore}
      </h2>
      <div role="group" aria-labelledby={`${part}-how`} className="ways four">
        {ways.map((one) => (
          <button
            key={one}
            aria-pressed={way === one}
            onClick={() => {
              choose(one)
            }}
            data-step={`${part}.way-${one}`}
          >
            <Icon name={ICONS[one]} />
            {copy.ways[one]}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Whether to ask before one goes. Once they said no, its button is there again and has the focus. */
interface Asked {
  of: InIt['is']
  isOpen: boolean
}

type GoneForGood = Extract<InIt, { is: 'voice' | 'words' }>
/** A photo is still on the phone. What they said and wrote is only here. */
const isGoneForGood = (one: InIt): one is GoneForGood => one.is === 'voice' || one.is === 'words'

interface QuestionProps {
  asks: string
  off: ReturnType<typeof offWhile>
  yes: () => void
  no: () => void
  part: string
}

function Question({ asks, off, yes, no, part }: QuestionProps) {
  const copy = useWords()
  return (
    <div className="card" role="group" aria-label={asks}>
      <p role="status" data-step={`${part}.takes-out`}>
        {asks}
      </p>
      <button className="big quiet" {...off} onClick={yes} data-step={`${part}.yes-out`}>
        {copy.post.remove}
      </button>
      <button className="plain" autoFocus onClick={no} data-step={`${part}.keep-it`}>
        {copy.mine.no}
      </button>
    </div>
  )
}

interface GoesAlongProps {
  has: InMessage
  /** Nobody else gets it. */
  isForMe: boolean
  part: 'post' | 'reply'
}

/** Right above the button, because the list may be out of sight by then. One thing alone needs no line. */
export function GoesAlong({ has, isForMe, part }: GoesAlongProps) {
  const { post: copy } = useWords()
  const inIt = inMessage(has)
  if (inIt.length < 2) return null
  const what = inIt.map((one) => alongOf(one, copy)).join(', ')
  return <p data-step={`${part}.goes-along`}>{isForMe ? copy.youKeep({ what }) : copy.youSend({ what })}</p>
}

function alongOf(one: InIt, copy: Said['post']): string {
  if (isGoneForGood(one)) return copy.along[one.is]
  // A number stays on one line with its word.
  return copy.files[one.is]({ count: one.keys.length }).replaceAll(' ', '\u00a0')
}

function textOf(one: InIt, copy: Said['post']): string {
  if (one.is === 'words') return `“${one.words}”`
  if (one.is === 'voice') return one.seconds === null ? copy.voice : copy.voiceOf({ time: clock(one.seconds) })
  return copy.files[one.is]({ count: one.keys.length })
}
/** What they wrote can be long, and they know it. */
const shortOf = (one: InIt, copy: Said['post']) => (one.is === 'words' ? copy.words : textOf(one, copy))

const REST_MS = 500
/** After one was taken out, another may stand under the finger. */
function useRest(): [boolean, () => void] {
  const [since, setSince] = useState(0)
  useEffect(() => {
    if (since === 0) return
    const over = setTimeout(() => {
      setSince(0)
    }, REST_MS)
    return () => {
      clearTimeout(over)
    }
  }, [since])
  return [
    since !== 0,
    () => {
      setSince(performance.now())
    },
  ]
}

/**
 * When one of the `lines` comes or goes, the page goes along, so whatever stands below stays under the finger. A question
 * opens below its line instead: gone along, it would open out of sight.
 */
function usePushesUp(lines: string): RefObject<HTMLDivElement | null> {
  const room = useRef<HTMLDivElement>(null)
  const height = useRef<number | null>(null)
  const last = useRef(lines)
  const heightNow = () => room.current?.getBoundingClientRect().height ?? 0
  useLayoutEffect(() => {
    const now = heightNow()
    const by = now - (height.current ?? now)
    height.current = now
    const isSame = last.current === lines
    last.current = lines
    if (by !== 0 && !isSame) window.scrollBy({ top: by, behavior: 'instant' })
  })
  // Larger letters, or a phone that is turned, change it too, and then nothing has to go along.
  useEffect(() => {
    if (!room.current) return
    const watch = new ResizeObserver(() => {
      height.current = heightNow()
    })
    watch.observe(room.current)
    return () => {
      watch.disconnect()
    }
  }, [])
  return room
}
