import type { CircleId, HasReplies, PersonId } from '@anvaya/shared'
import type { ReactNode } from 'react'
import type { ThingPage } from '../../../web/src/flows'
import type { Sounds } from './files'
import { Replies } from './replies'
import type { Landing } from './replies'

interface UnderProps {
  to: HasReplies
  /** Only its owner is told. */
  sharedIn: CircleId[] | null | undefined
  /** Nobody else would read a reply, so there is nothing to reply where they aren't any more. */
  onlyWith?: PersonId | null
  seen: Pick<ThingPage, 'me' | 'members' | 'circles'> & {
    sounds: Sounds
    /** Where the page they come from shows it. */
    circleIds: CircleId[]
    landsAt: Landing | null
  }
  children: ReactNode
}
/** The replies, and what stands below them. Whoever comes from no list is asked in no circle: we look in each of theirs. */
export function Under({ to, sharedIn, onlyWith = null, seen, children }: UnderProps) {
  const { circles, circleIds, landsAt, me, members, sounds } = seen
  const shownIn = sharedIn ?? (circleIds.length > 0 ? circleIds : circles.map(({ id }) => id))
  return (
    <Replies
      to={to}
      circles={circles
        .filter(({ id }) => shownIn.includes(id))
        .map(({ id, name, members: there }) => {
          return { id, name, mayReply: onlyWith === null || there.some(({ id: one }) => one === onlyWith) }
        })}
      isGuessed={!sharedIn && circleIds.length === 0}
      landsAt={landsAt}
      {...{ me, members, sounds }}
    >
      {children}
    </Replies>
  )
}
