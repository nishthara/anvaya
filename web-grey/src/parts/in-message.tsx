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
  has: InMessage
  flow: Parameters<typeof takeOut>[0]
  ways: readonly Way[]
  way: Way
  choose: (way: Way) => void
  isSending: boolean
  /** Which flow this is part of. It begins the names of the steps. */
  part: 'post'
}

/** All that is in what they are about to send, whichever way is open, and below it the ways to add more. */
export function InYourMessage({ has, flow, ways, way, choose, isSending, part }: InYourMessageProps) {
  const { post: copy } = useWords()
  const inIt = inMessage(has)
  const more = useRef<HTMLHeadingElement>(null)
  const room = usePushesUp()
  const [isResting, rest] = useRest()
  return (
    <div className="col">
      <div ref={room} className="in-message">
        {inIt.length > 0 && (
          <section aria-label={copy.message} data-step={`${part}.message`}>
            <h2>{copy.message}</h2>
            <ul>
              {inIt.map((one) => (
                <li key={one.is} className="row" data-step={`${part}.in-it`}>
                  <Icon name={ICONS[WAY_OF[one.is]]} />
                  <span className={one.is === 'words' ? 'grow one-line' : 'grow'}>{textOf(one, copy)}</span>
                  <button
                    className="plain"
                    aria-label={copy.takeOut({ what: shortOf(one, copy) })}
                    {...offWhile({ isWorking: isSending, isResting })}
                    onClick={() => {
                      takeOut(flow, one)
                      rest()
                      // Its button goes with it, and a keyboard would begin at the top of the page again.
                      more.current?.focus({ preventScroll: true })
                    }}
                    data-step={`${part}.take-out`}
                  >
                    {copy.remove}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p role="status" className="unseen">
          {inIt.length > 0 && `${copy.message}: ${inIt.map((one) => shortOf(one, copy)).join(', ')}`}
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

/** When it becomes higher or lower, the page goes along, so whatever stands below stays under the finger. */
function usePushesUp(): RefObject<HTMLDivElement | null> {
  const room = useRef<HTMLDivElement>(null)
  const height = useRef<number | null>(null)
  const heightNow = () => room.current?.getBoundingClientRect().height ?? 0
  useLayoutEffect(() => {
    const now = heightNow()
    const by = now - (height.current ?? now)
    height.current = now
    if (by !== 0) window.scrollBy({ top: by, behavior: 'instant' })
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
