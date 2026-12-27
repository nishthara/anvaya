import { useState } from 'react'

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
