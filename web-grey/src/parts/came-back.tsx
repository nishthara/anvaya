import { useEffect, useRef } from 'react'
import type { More } from '../../../web/src/flows'
import { useAddress } from '../router'

/** As many times as they may have asked for older ones before. */
const TRIES = 20

/** Stands below a list. Brings somebody back to the card they had opened, which the address names. Then it does nothing more. */
export function CameBack({ more, show }: { more: More; show: () => void }) {
  const at = new URL(useAddress(), window.location.origin).searchParams.get('at')
  const left = useRef(TRIES)
  useEffect(() => {
    if (at === null || left.current === 0 || more === 'loading') return
    const card = document.getElementById(at)
    card?.scrollIntoView({ block: 'center' })
    if (card !== null || more !== 'there') {
      left.current = 0
      return
    }
    left.current -= 1
    show()
  })
  return null
}
