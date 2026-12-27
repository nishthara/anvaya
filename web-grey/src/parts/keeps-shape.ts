import { useState, useSyncExternalStore } from 'react'
import { asOpened, goneFrom, hasCome } from '../as-opened'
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
