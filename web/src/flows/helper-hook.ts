import { useEffect } from 'react'
import { createEar } from '../recording/ear'
import { createTalk } from './helper'
import { createHelperThere } from './helper-there'
import { phone, useFlow } from './hooks'

/** Whether to show the way to `useHelper`. */
export const useHelperThere = () => useFlow((call) => createHelperThere(call))

/** Talking to Anvaya. When the phone is put away, the microphone closes and it stops speaking. */
export function useHelper() {
  const [state, flow] = useFlow((call) => createTalk({ call, put: phone.put, ear: createEar, sound: phone.sound }))
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'hidden') flow.quiet()
    }
    document.addEventListener('visibilitychange', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
    }
  }, [flow])
  return [state, flow] as const
}
