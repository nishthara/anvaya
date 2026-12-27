import type { MediaId, Member, PersonId } from '@anvaya/shared'
import type { Call } from '../api/client'
import type { Joining } from '../changes/true-page'
import { createFile } from './file'
import type { FileFlow } from './file'

/**
 * The picture beside somebody's name, or null: then show the first letter of it. Whoever isn't in the circle any more has
 * none, and neither has somebody whose picture is hidden in only one of these circles.
 */
export function pictureIn(members: Pick<Member, 'id' | 'pictureId'>[], personId: PersonId | null): MediaId | null {
  const theirs = members.filter(({ id }) => id === personId).map(({ pictureId }) => pictureId)
  return theirs.includes(null) ? null : (theirs[0] ?? null)
}

interface One {
  file: FileFlow
  /** How many places on the page show it. */
  faces: number
  leave: () => void
  renewing: Promise<void> | null
}

interface FacesNeeds {
  call: Call
  join: (kept: Joining) => () => void
  /** Changes when somebody else is here. Nothing is shared between two people. */
  turn: () => number
}

/** One face stands in many places of a page, and is asked for and loaded once. */
export function createFaces({ call, join, turn }: FacesNeeds) {
  const shown = new Map<string, One>()

  return (mediaId: MediaId): Omit<FileFlow, 'kept'> => {
    const key = `${String(turn())} ${mediaId}`
    const one = shown.get(key) ?? { file: createFile(call, mediaId), faces: 0, leave: () => undefined, renewing: null }
    shown.set(key, one)
    const { file } = one
    return {
      now: file.now,
      watch: file.watch,
      async open() {
        one.faces += 1
        const isFirst = one.faces === 1
        if (isFirst) one.leave = join(file.kept)
        // The others wait for what the first has asked for.
        if (isFirst || file.now().is === 'ready') await file.open()
      },
      close() {
        one.faces -= 1
        if (one.faces > 0) return
        one.leave()
        file.close()
        if (shown.get(key) === one) shown.delete(key)
      },
      /** Its address ends for all of them at the same moment. */
      broken: () =>
        (one.renewing ??= file.broken().finally(() => {
          one.renewing = null
        })),
    }
  }
}
