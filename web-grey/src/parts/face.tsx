import type { ChildId, MediaId, Member, PersonId } from '@anvaya/shared'
import { useFace } from '../../../web/src/flows'

/** The first letter as somebody reads it. In Tamil and Hindi that is more than one character. */
export function initialOf(name: string): string {
  const [first] = new Intl.Segmenter().segment(name.trim())
  return first?.segment.toUpperCase() ?? ''
}

/** Who it is, for a design that draws somebody. */
export type Who = Pick<Member, 'id' | 'callName'>
/** Nobody yet for whoever hasn't joined: their id may still change. */
export function whoJoined(members: (Who & Pick<Member, 'joined'>)[], personId: PersonId): Who | undefined {
  return members.find(({ id, joined }) => id === personId && joined)
}

export interface FaceProps {
  name: string
  /** Not shown here. A design may draw the same figure for them on every page. */
  who?: Who | undefined
  childId?: ChildId
  /** From `pictureIn`, or of somebody in a circle. Without one, the letter stays. */
  picture?: MediaId | null | undefined
  size?: 'large' | 'small-face' | '' | undefined
}

export function Face({ name, picture, size = '' }: FaceProps) {
  return (
    <span className={`face ${size}`} aria-hidden="true">
      {initialOf(name)}
      {picture && <Picture key={picture} id={picture} />}
    </span>
  )
}

/** Over the letter, which is there until this can be seen, and again when it can't. The name always stands beside it. */
export function Picture({ id }: { id: MediaId }) {
  const [state, flow] = useFace(id)
  if (state.is !== 'ready') return null
  return <img src={state.url} alt="" onError={() => void flow.broken()} data-step="face.picture" />
}
