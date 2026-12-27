import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

/** As long as an answer to a tap may take. */
const TAP_MS = 2000

/**
 * Stays as high as it was when something in it goes by itself, so nothing below moves up under a finger. A tap in it
 * may make it smaller again, unless it `isFirm`: then a quick second tap would land on what stands below.
 */
export function Holds({ isFirm = false, children }: { isFirm?: boolean; children: ReactNode }) {
  const room = useRef<HTMLDivElement>(null)
  const inside = useRef<HTMLDivElement>(null)
  const height = useRef(0)
  const tapped = useRef(-Infinity)
  const keep = (px: number) => {
    height.current = px
    if (room.current) room.current.style.minHeight = `${String(px)}px`
  }
  useLayoutEffect(() => {
    if (!inside.current) return
    const watch = new ResizeObserver(([seen]) => {
      if (!seen) return
      const { height: now } = seen.contentRect
      if (now > height.current || performance.now() - tapped.current < TAP_MS) keep(now)
    })
    watch.observe(inside.current)
    return () => {
      watch.disconnect()
    }
  }, [])
  return (
    <div
      ref={room}
      onClick={() => {
        if (isFirm) return
        tapped.current = performance.now()
        keep(inside.current?.offsetHeight ?? 0)
      }}
    >
      <div ref={inside} className="col">
        {children}
      </div>
    </div>
  )
}
