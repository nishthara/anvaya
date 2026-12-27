import type { Happened } from '@anvaya/shared'
import { useRef, useState } from 'react'
import { useKept } from '../../../web/src/flows'
import type { Found, Search } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { happenedOn } from '../../../web-grey/src/dates'
import { WhenHappened } from './when-happened'

const WAYS = ['happened', 'arrived'] as const

/** A year is enough, on one's own timeline or a circle's. */
export function FindDay({ find }: { find: (search: Search) => void }) {
  const copy = useWords()
  const [by, setBy] = useKept<Search['by']>('timeline.by', 'happened')
  const [on, setOn] = useKept<Happened | null>('timeline.on', null)
  const [isOpen, setIsOpen] = useKept('timeline.find', false)
  const [isMissing, setIsMissing] = useState(false)
  const around = useRef<HTMLDetailsElement>(null)
  return (
    <details
      className="fold"
      ref={around}
      open={isOpen}
      onToggle={({ currentTarget }) => {
        setIsOpen(currentTarget.open)
      }}
    >
      <summary data-step="timeline.find">{copy.time.find}</summary>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          setIsMissing(on === null)
          if (on === null) return
          find({ by, on })
          // At the element, since what it is by now arrives here only a moment later.
          if (around.current) around.current.open = false
        }}
      >
        <div role="group" aria-label={copy.time.by} className="choices">
          {WAYS.map((way) => (
            <button
              key={way}
              type="button"
              className="choice"
              aria-pressed={by === way}
              onClick={() => {
                setBy(way)
              }}
              data-step={`timeline.by-${way}`}
            >
              {copy.time.byWay[way]}
            </button>
          ))}
        </div>
        <WhenHappened was={on} change={setOn} part="timeline" label={copy.time.findHint} />
        <p role="alert">{isMissing && on === null && copy.time.needYear}</p>
        <button className="press" type="submit" data-step="timeline.go">
          {copy.time.go}
        </button>
      </form>
    </details>
  )
}

interface DaysProps {
  page: Found
  flow: { open: () => Promise<void>; find: (search: Search) => Promise<void> }
}
/** Which days these are, and the way back to everything. */
export function DaysFound({ page: { search, looking }, flow }: DaysProps) {
  const [{ words: copy, tag }] = useLanguage()
  if (looking === 'failed') {
    return (
      <>
        <p role="alert">{copy.time.failed}</p>
        <button className="press other" onClick={() => void flow.open()}>
          {copy.tryAgain}
        </button>
      </>
    )
  }
  if (looking === 'looking') return <p role="status">{copy.time.looking}</p>
  const { by, on } = search
  if (!on) return null
  return (
    <>
      <h2 role="status" data-step="timeline.found">
        {copy.time.found[by]({ when: happenedOn(on, tag) })}
      </h2>
      <button className="word" onClick={() => void flow.find({ by: 'arrived', on: null })} data-step="timeline.all">
        {copy.time.all}
      </button>
    </>
  )
}

/** Never while they are still being looked for. */
export function NoDays({ page: { search, looking, timeline }, none }: { page: Found; none: string }) {
  const copy = useWords()
  if (looking !== 'nothing' || timeline.length > 0) return null
  return <p className="soft">{search.on ? copy.time.nothing[search.by] : none}</p>
}
