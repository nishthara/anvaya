import { useEffect, useState } from 'react'
import { takeSecret } from './private-link'

/** The secret of the private link or invitation that opened this page. Null without one. */
export function useSecret(): string | null {
  const [secret, setSecret] = useState(() => takeSecret(window))
  useEffect(() => {
    // Another link, opened in the same tab.
    const look = () => {
      setSecret(takeSecret(window))
    }
    window.addEventListener('hashchange', look)
    return () => {
      window.removeEventListener('hashchange', look)
    }
  }, [])
  return secret
}
