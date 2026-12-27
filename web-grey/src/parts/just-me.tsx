import type { AddedThing, CircleId, Named, PersonId } from '@anvaya/shared'
import { useEffect } from 'react'
import { mayGo, useAdding } from '../../../web/src/flows'
import { useLanguage } from '../copy'

/** What stands beside it, by name for whoever looks for the step. */
const SAYS = { isIn: 'just-me.is-in', isOut: 'just-me.is-out', mayGo: 'just-me.may-go' } as const

interface Props {
  what: AddedThing
  isIn: boolean
  /** Also when it is taken back, and when they leave. Otherwise they are told beforehand that it goes, as nobody says so later. */
  stays?: boolean
}

interface OwnProps {
  what: AddedThing
  /** `circles`: only whoever shared it is told, and of a letter it is those where they are themselves. */
  thing: { circles?: CircleId[] | null | undefined; inJustMe?: true | undefined; to?: Named | null }
  /** Null when it is their own. */
  by: Named | null
  seen: { me: { id: PersonId }; circles: { id: CircleId }[] }
}
/** Below a post, a letter or a memory, unless it stands there by itself. */
export function ThisToJustMe({ what, thing, by, seen: { me, circles } }: OwnProps) {
  const { to = null, inJustMe } = thing
  // A letter to one person never says its circle, and doesn't stand there by itself while they are in it.
  if (to === null && isThereAlready(thing.circles, circles)) return null
  return (
    <ToJustMe
      what={what}
      isIn={inJustMe === true}
      stays={!mayGo(what.kind, { by: by?.personId ?? me.id, to }, me.id)}
    />
  )
}

/** For the page that only they see. */
export function ToJustMe({ what, isIn: wasIn, stays = false }: Props) {
  const [{ words, langs }] = useLanguage()
  const [{ isIn, is, trouble }, flow] = useAdding(what, wasIn)
  // They may have added it on another phone.
  useEffect(() => {
    flow.seen(wasIn)
  }, [flow, wasIn])
  const [copy, lang] = [words.justMe, langs.justMe]
  const does = is === 'working' ? 'adding' : isIn ? 'takeOut' : 'add'
  return (
    <div className="col tight">
      <button
        className="plain"
        lang={lang[does]}
        // It keeps the keyboard, which a disabled one loses.
        aria-disabled={is === 'working'}
        onClick={() => void flow.put(!isIn)}
        data-step={isIn ? 'just-me.take-out' : 'just-me.add'}
      >
        {copy[does]}
      </button>
      <Says isIn={isIn} wasTakenOut={is === 'taken_out'} stays={stays} />
      <p role="alert" lang={trouble ? lang.trouble[trouble] : undefined}>
        {trouble && copy.trouble[trouble]}
      </p>
    </div>
  )
}

/** What is so now, or could be later. */
function Says({ isIn, wasTakenOut, stays }: { isIn: boolean; wasTakenOut: boolean; stays: boolean }) {
  const [{ words, langs }] = useLanguage()
  const says = isIn ? 'isIn' : wasTakenOut ? 'isOut' : stays ? null : 'mayGo'
  return (
    <p
      className="small soft middle"
      role="status"
      lang={says ? langs.justMe[says] : undefined}
      data-step={says ? SAYS[says] : undefined}
    >
      {says && words.justMe[says]}
    </p>
  )
}

/** Their own that is in no circle where they are stands there by itself, so there is nothing to add. */
export const isThereAlready = (theirs: CircleId[] | null | undefined, circles: { id: CircleId }[]) =>
  Array.isArray(theirs) && !theirs.some((id) => circles.some((circle) => circle.id === id))
