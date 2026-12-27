import { useState } from 'react'
import type { PlayerState } from '../../../web/src/flows'

/** From the tap on. After a sound that failed, the next tap counts again. */
export const isPlayed = (sound: PlayerState, id: string) =>
  (sound.is === 'loading' || sound.is === 'playing') && sound.what === id

/** Playing the story opens a line below it. What turns up after that tap waits for the next one. */
export function useOpensWith(isPlaying: boolean, isThere: boolean) {
  const [isOpen, setIsOpen] = useState(false)
  const [wasPlaying, setWasPlaying] = useState(isPlaying)
  if (isPlaying !== wasPlaying) {
    setWasPlaying(isPlaying)
    if (isPlaying && isThere) setIsOpen(true)
  }
  return {
    open: isOpen,
    onToggle: ({ currentTarget }: { currentTarget: HTMLDetailsElement }) => {
      setIsOpen(currentTarget.open)
    },
  }
}
