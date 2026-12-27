import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLanguage } from '../copy'
import type { Sounds } from './files'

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
  show: () => void
}

/**
 * Somebody else may change what is open here. The old one goes at once, and its place stays as it was, so that nothing
 * moves under a finger. The new one may need more room, so it waits for a tap.
 */
export function useHeld(what: unknown, isMine: boolean, [, { quiet }]: Sounds): Held {
  const now = asSeen(what)
  const [shown, setShown] = useState(now)
  const hasChanged = !isMine && now !== shown
  // The button that stops a voice goes as well.
  useEffect(() => {
    if (hasChanged) quiet()
  }, [hasChanged, quiet])
  return {
    hasChanged,
    show: () => {
      setShown(now)
    },
  }
}

export function HeldTitle({ held: { hasChanged }, children }: { held: Held; children: string }) {
  const [{ words, langs }] = useLanguage()
  const [box, height] = useHeight()
  if (!hasChanged)
    return (
      <span className="held-title" ref={box}>
        {children}
      </span>
    )
  return (
    <span className="held-title" style={{ height }} role="status" lang={langs.thing.hasChanged}>
      {words.thing.hasChanged}
    </span>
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
      <button className="big quiet" onClick={show} lang={langs.thing.showIt} data-step="thing.show-it">
        {words.thing.showIt}
      </button>
    </div>
  )
}
