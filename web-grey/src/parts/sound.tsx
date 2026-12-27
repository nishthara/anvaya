import { useState } from 'react'
import type { PlayerState } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Icon } from './icons'

export const isOn = (sound: PlayerState, what: string) =>
  (sound.is === 'playing' || sound.is === 'loading') && sound.what === what

interface PlayProps {
  sound: PlayerState
  /** As the flow names it. */
  what: string
  label: string
  play: () => void
  stop: () => void
  step?: string
  round?: boolean
}

/** Plays, and stops when it is pressed again. */
export function PlayButton({ sound, what, label, play, stop, step, round = false }: PlayProps) {
  const copy = useWords()
  const on = isOn(sound, what)
  return (
    <button
      className={round ? 'round' : 'play'}
      aria-label={on ? copy.stop : label}
      onClick={on ? stop : play}
      data-step={step}
    >
      <Icon name={on ? 'stop' : 'play'} />
    </button>
  )
}

/** Why nothing is heard yet, or at all. Once it has said something it keeps its room, because it goes by itself. */
export function SoundTrouble({ sound, what }: { sound: PlayerState; what?: string }) {
  const copy = useWords()
  const why = whySilent(sound, what)
  const [hasSpoken, setHasSpoken] = useState(false)
  if (why && !hasSpoken) setHasSpoken(true)
  return (
    <p role="status" className="small one-place">
      {hasSpoken &&
        Object.entries(copy.sound).map(([reason, words]) => (
          <span key={reason} className={reason === why ? undefined : 'only-room'}>
            {words}
          </span>
        ))}
    </p>
  )
}

function whySilent(sound: PlayerState, what: string | undefined) {
  if (sound.is === 'quiet' || (what !== undefined && sound.what !== what)) return null
  if (sound.is === 'failed') return sound.why
  return sound.is === 'loading' && sound.gettingReady ? 'gettingReady' : null
}
