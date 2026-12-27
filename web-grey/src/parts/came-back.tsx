import { useEffect, useState } from 'react'
import type { More, TimelineItem } from '../../../web/src/flows'
import { useAddress } from '../router'
import { Older } from './older'

/** Nobody asked for more than so many before they opened the card. */
const MOST = 400

interface Back {
  timeline: TimelineItem[]
  more: More
  show: () => void
}

/**
 * Brings somebody back to the card they had opened, which the address names, and says whether it is still looking for it.
 * Until then nothing may stand below the list, or it would move with every page that comes.
 */
export function useCameBack({ timeline, more, show }: Back): boolean {
  const at = new URL(useAddress(), window.location.origin).searchParams.get('at')
  const [isOver, setIsOver] = useState(at === null)
  const isFound = timeline.some(({ entry }) => entry.id === at)
  const canGoOn = (more === 'there' || more === 'loading') && timeline.length < MOST
  if (!isOver && (isFound || !canGoOn)) setIsOver(true)
  useEffect(() => {
    if (!isOver && more === 'there') show()
  }, [isOver, more, show])
  useEffect(() => {
    if (isOver && at !== null) document.getElementById(at)?.scrollIntoView({ block: 'center' })
  }, [isOver, at])
  return !isOver
}

/** Below a list that somebody may come back to, when nothing else stands there. */
export function OlderOnceBack(props: Back) {
  return !useCameBack(props) && <Older {...props} />
}
