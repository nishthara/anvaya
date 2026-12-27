import { useState, useSyncExternalStore } from 'react'
import type { NewThing } from '../../../web/src/flows'
import { asOpened, goneFrom, hasCome, inPlace } from '../as-opened'
import type { AtHome } from '../as-opened'

const SEEN = 'visibilitychange'
function watch(changed: () => void): () => void {
  document.addEventListener(SEEN, changed)
  return () => {
    document.removeEventListener(SEEN, changed)
  }
}
const isSeen = () => document.visibilityState === 'visible'

/**
 * While home is open, nothing comes in or goes by itself, or a finger would land on something else. Whatever comes waits
 * until they ask for it, or until nobody is looking.
 */
export function useAsOpened({ home, people }: AtHome) {
  const now = { home, people }
  const [before, setOpened] = useState<AtHome | null>(now)
  const opened = before ?? now
  const isLooking = useSyncExternalStore(watch, isSeen)
  const isOther = opened.home !== home || opened.people !== people
  if (before === null || (!isLooking && isOther)) setOpened(now)
  return {
    home: asOpened(opened, now),
    people: opened.people,
    gone: goneFrom(now),
    hasCome: hasCome(opened, now),
    /** From now on, what there is now. */
    showsAll: () => {
      setOpened(null)
    },
  }
}

/** The same for a list of all that is new. Older ones that they ask for go below it. */
export function useInPlace(now: NewThing[]) {
  const [before, setOpened] = useState<NewThing[] | null>(now)
  const isLooking = useSyncExternalStore(watch, isSeen)
  const { shown, hasCome } = before === null || !isLooking ? { shown: now, hasCome: false } : inPlace(before, now)
  if (before === null || shown.some((one, place) => one !== before[place]) || shown.length !== before.length)
    setOpened(shown)
  return {
    things: shown,
    isGone: (one: NewThing) => !now.some(({ key }) => key === one.key),
    hasCome,
    /** From now on, what there is now. */
    showsAll: () => {
      setOpened(null)
    },
  }
}
