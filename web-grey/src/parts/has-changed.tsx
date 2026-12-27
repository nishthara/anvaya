import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLanguage, useWords } from '../copy'
import type { Sounds } from './files'
import { Page } from './page'

/** Whether a file has been made ready says nothing about what somebody changed. Its place is as high before it is. */
const asSeen = (what: unknown) => JSON.stringify(what, (key, value: unknown) => (key === 'status' ? undefined : value))

/** How high it is by itself, on whatever phone, with whatever letters. */
function useHeight() {
  const [height, setHeight] = useState(0)
  const box = useCallback((element: HTMLElement | null) => {
    if (!element) return
    const watching = new ResizeObserver(() => {
      setHeight(element.getBoundingClientRect().height)
    })
    watching.observe(element)
    return () => {
      watching.disconnect()
    }
  }, [])
  return [box, height] as const
}

export interface Held {
  /** What they were looking at isn't like that any more, and they haven't asked for the new one yet. */
  hasChanged: boolean
  /** Then the old title may not stay either. */
  hasNewTitle: boolean
  show: () => void
}

/**
 * Somebody else may change what is open here. The old one goes at once, and its place stays as it was, so that nothing
 * moves under a finger. The new one may need more room, so it waits for a tap.
 */
export function useHeld(title: string, what: unknown, isMine: boolean, [, { quiet }]: Sounds): Held {
  const now = { title, what: asSeen(what) }
  const [shown, setShown] = useState(now)
  const hasNewTitle = !isMine && now.title !== shown.title
  const hasChanged = hasNewTitle || (!isMine && now.what !== shown.what)
  // The button that stops a voice goes as well.
  useEffect(() => {
    if (hasChanged) quiet()
  }, [hasChanged, quiet])
  return {
    ...{ hasChanged, hasNewTitle },
    show: () => {
      setShown(now)
    },
  }
}

interface HeldPageProps {
  held: Held
  title: string
  back: string
  children: ReactNode
}
/** With a new title its place is empty: how high that one is nobody knows yet. The button below says what happened. */
export function HeldPage({ held: { hasNewTitle }, title, back, children }: HeldPageProps) {
  const copy = useWords()
  const [box, height] = useHeight()
  const heading = hasNewTitle ? (
    <span key="held" className="held-title" style={{ height }} />
  ) : (
    <span key="shown" className="held-title" ref={box}>
      {title}
    </span>
  )
  return (
    <Page title={hasNewTitle ? copy.thing.hasChanged : title} heading={heading} back={back}>
      {children}
    </Page>
  )
}

export function HeldWhile({ held: { hasChanged, show }, children }: { held: Held; children: ReactNode }) {
  const [{ words, langs }] = useLanguage()
  const [box, height] = useHeight()
  if (!hasChanged)
    return (
      <div className="held" ref={box}>
        {children}
      </div>
    )
  return (
    <div className="held" style={{ height }}>
      <div className="stays-in-sight" role="status">
        <button className="big quiet" onClick={show} lang={langs.thing.hasChanged} data-step="thing.show-it">
          {words.thing.hasChanged}
        </button>
      </div>
    </div>
  )
}
