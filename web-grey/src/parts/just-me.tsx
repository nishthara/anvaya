import type { AddedThing, CircleId } from '@anvaya/shared'
import { useEffect } from 'react'
import { useAdding } from '../../../web/src/flows'
import { useLanguage } from '../copy'

/** What stands beside it, by name for whoever looks for the step. */
const SAYS = { isIn: 'just-me.is-in', isOut: 'just-me.is-out', mayGo: 'just-me.may-go' } as const

interface Props {
  what: AddedThing
  isIn: boolean
}

interface OwnProps {
  what: AddedThing
  /** `circles`: only whoever shared it is told, and of a letter it is those where they are themselves. */
  thing: { circles?: CircleId[] | null | undefined; inJustMe?: true | undefined }
  /** Theirs. */
  circles: { id: CircleId }[]
}
/** Below a post, a letter or a memory, unless it stands there by itself. */
export const ThisToJustMe = ({ what, thing, circles }: OwnProps) =>
  !isThereAlready(thing.circles, circles) && <ToJustMe what={what} isIn={thing.inJustMe === true} />

/** For the page that only they see. */
export function ToJustMe({ what, isIn: wasIn }: Props) {
  const [{ words, langs }] = useLanguage()
  const [{ isIn, is, trouble }, flow] = useAdding(what, wasIn)
  // They may have added it on another phone.
  useEffect(() => {
    flow.seen(wasIn)
  }, [flow, wasIn])
  const [copy, lang] = [words.justMe, langs.justMe]
  const says = isIn ? 'isIn' : is === 'taken_out' ? 'isOut' : 'mayGo'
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
      <p className="small soft middle" role="status" lang={lang[says]} data-step={SAYS[says]}>
        {copy[says]}
      </p>
      <p role="alert" lang={trouble ? lang.trouble[trouble] : undefined}>
        {trouble && copy.trouble[trouble]}
      </p>
    </div>
  )
}

/** Their own that is in no circle where they are stands there by itself, so there is nothing to add. */
export const isThereAlready = (theirs: CircleId[] | null | undefined, circles: { id: CircleId }[]) =>
  Array.isArray(theirs) && !theirs.some((id) => circles.some((circle) => circle.id === id))
