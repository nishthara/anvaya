import type { ReactNode } from 'react'

/**
 * What stands below something that may still appear. It keeps its place and can't be tapped until that is known, so that
 * nothing slips away from under a finger. After two seconds it is there in any case.
 */
export const OnceKnown = ({ is, children }: { is: boolean; children: ReactNode }) => (
  <div className={is ? 'in-place' : 'in-place not-yet'}>{children}</div>
)
